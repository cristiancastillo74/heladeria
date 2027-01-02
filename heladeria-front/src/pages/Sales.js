import React, { useEffect, useState } from "react";
import { saveSales } from "../services/saleService";
import { getProducts } from "../services/productService";
import FlavorModal from "./FlavorModals";
import { getSaleProInvents } from "../services/proInventService";
import { getProductExtras } from "../services/productExtraService";
import { useAuth } from "../context/AuthContext";
import { useBranding } from "../context/BrandingContext";
import { useLoading, useLoadingEffect } from "../context/LoadingContext";
import { showAlert, showPrompt } from "../component/DialogHost";
import PaginatedTable from "../component/PaginatedTable";
import ButtonSpinner from "../component/ButtonSpinner";
import useSubmitLock from "../utils/useSubmitLock";
import { PAYMENT_METHOD, getPaymentMethodLabel } from "../utils/paymentMethods";

const createSaleTab = (id, branchId = '') => ({
  id,
  name: `Venta ${id}`,
  cart: [],
  branchId
});

const createDefaultWorkspace = (branchId = '') => {
  const tab = createSaleTab(1, branchId);
  return { tabs: [tab], activeId: tab.id };
};

const getDraftStorageKey = (user) => {
  const userKey = user?.id ?? user?.username;
  return userKey != null ? `heladeria:salesWorkspace:${userKey}` : null;
};

const loadWorkspace = (storageKey, branchId) => {
  if (!storageKey) return createDefaultWorkspace(branchId);

  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) return createDefaultWorkspace(branchId);

    const parsed = JSON.parse(stored);
    if (!parsed || !Array.isArray(parsed.tabs)) return createDefaultWorkspace(branchId);

    const tabs = parsed.tabs
      .filter((tab) => tab && tab.id != null && Array.isArray(tab.cart))
      .map((tab) => {
        const id = Number(tab.id);
        return {
          id,
          name: typeof tab.name === 'string' && tab.name.trim() ? tab.name : `Venta ${id}`,
          cart: tab.cart.filter((item) => item && typeof item === 'object' && item.id != null),
          branchId: tab.branchId != null ? String(tab.branchId) : ''
        };
      })
      .filter((tab) => Number.isFinite(tab.id));

    if (tabs.length === 0) return createDefaultWorkspace(branchId);

    const activeId = tabs.some((tab) => tab.id === Number(parsed.activeId))
      ? Number(parsed.activeId)
      : tabs[0].id;

    return { tabs, activeId };
  } catch (err) {
    console.error('No se pudieron recuperar los borradores de ventas:', err);
    return createDefaultWorkspace(branchId);
  }
};

const EmptyCartIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    className="h-8 w-8"
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.7a1 1 0 0 0 1-.8L20 7H7"
    />
    <circle cx="10" cy="19" r="1" />
    <circle cx="17" cy="19" r="1" />
  </svg>
);

const removeWorkspaceTab = (workspace, tabId, branchId) => {
  const tabIndex = workspace.tabs.findIndex((tab) => tab.id === tabId);
  if (tabIndex === -1) return workspace;

  const remainingTabs = workspace.tabs.filter((tab) => tab.id !== tabId);
  if (remainingTabs.length === 0) {
    const nextId = Math.max(...workspace.tabs.map((tab) => tab.id), 0) + 1;
    const newTab = createSaleTab(nextId, branchId);
    return { tabs: [newTab], activeId: newTab.id };
  }

  const activeId = workspace.activeId === tabId
    ? remainingTabs[Math.min(tabIndex, remainingTabs.length - 1)].id
    : workspace.activeId;

  return { ...workspace, tabs: remainingTabs, activeId };
};


const Sales = () => {
  const { currentUser, currentBranch, activeBranch, activeBranchId, availableBranches, isGlobalAdmin, hasPermission } = useAuth();
  const { branding } = useBranding();
  const { runWithLoading } = useLoading();
  const draftStorageKey = getDraftStorageKey(currentUser);
  const [salesWorkspace, setSalesWorkspace] = useState(() => loadWorkspace(draftStorageKey, activeBranchId || ''));
  const activeSale = salesWorkspace.tabs.find((tab) => tab.id === salesWorkspace.activeId);
  const cart = activeSale?.cart || [];
  const selectedBranchId = cart.length
    ? activeSale.branchId
    : activeBranchId || activeSale?.branchId || '';
  const [tabToDelete, setTabToDelete] = useState(null);
  const [products, setProducts]               = useState([]);
  const [productExtras, setProductExtras]     = useState([]);
  const [InvProducts, setInvProducts]         = useState([]);
  const [error, setError]                     = useState(null);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingInventory, setLoadingInventory] = useState(true);
  const loading = loadingProducts || loadingInventory;
  const [showModal, setShowModal]             = useState(false);
  const [saleInfo, setSaleInfo]               = useState(null);
  const [showFlavorModal, setShowFlavorModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isSavingSale, runLockedSaleSave] = useSubmitLock();
  useLoadingEffect(loading, 'Cargando ventas...');

  useEffect(() => {
    if (!draftStorageKey) return;
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(salesWorkspace));
    } catch (err) {
      console.error('No se pudieron guardar los borradores de ventas:', err);
    }
  }, [salesWorkspace, draftStorageKey]);

  const setCart = (nextCart) => {
    setSalesWorkspace((workspace) => ({
      ...workspace,
      tabs: workspace.tabs.map((tab) => {
        if (tab.id !== workspace.activeId) return tab;
        const cartValue = typeof nextCart === 'function' ? nextCart(tab.cart) : nextCart;
        return {
          ...tab,
          cart: cartValue,
          branchId: tab.cart.length === 0 ? (activeBranchId || tab.branchId || '') : tab.branchId
        };
      })
    }));
  };

  const addSaleTab = () => {
    setSalesWorkspace((workspace) => {
      const id = Math.max(...workspace.tabs.map((tab) => tab.id), 0) + 1;
      const newTab = createSaleTab(id, activeBranchId || '');
      return { tabs: [...workspace.tabs, newTab], activeId: id };
    });
  };

  const completeActiveSale = (completedId) => {
    setSalesWorkspace((workspace) => removeWorkspaceTab(workspace, completedId, activeBranchId || ''));
  };

  const requestDeleteTab = (event, tabId) => {
    event.stopPropagation();
    setTabToDelete(tabId);
  };

  const cancelDeleteTab = () => {
    setTabToDelete(null);
  };

  const confirmDeleteTab = () => {
    if (tabToDelete == null) return;
    setSalesWorkspace((workspace) => removeWorkspaceTab(workspace, tabToDelete, activeBranchId || ''));
    setTabToDelete(null);
  };

  const tabToDeleteData = tabToDelete != null
    ? salesWorkspace.tabs.find((tab) => tab.id === tabToDelete)
    : null;

  const iceCreamProducts = products.filter((product) => product.isIceCream);
  const otherProducts = InvProducts.filter((entry) => entry.product && !entry.product.isIceCream);
  const iceCreamButtonColor = branding.iceCreamButtonColor;
  const otherProductButtonColor = branding.otherProductButtonColor;

  const isProductSelected = (product) => cart.some((item) =>
    (product.id != null && String(item.id) === String(product.id))
    || item.name === product.name
  );

  const isIceCreamChipSelected = (product) =>
    isProductSelected(product)
    || (showFlavorModal && selectedProduct
      && String(selectedProduct.id) === String(product.id));



  
  useEffect(() => {
    setSalesWorkspace((workspace) => ({
      ...workspace,
      tabs: workspace.tabs.map((tab) => tab.cart.length === 0
        ? { ...tab, branchId: activeBranchId || '' }
        : tab)
    }));
  }, [activeBranchId]);

  useEffect(() => {
    const fetchProducts = async () => {
      try{
        const [data, extras] = await Promise.all([
          getProducts(),
          getProductExtras()
        ]);
        setProducts(data);
        setProductExtras(extras);
      }catch(err){
        setError('error al obtener Productos');
        console.error(err);
      } finally{
        setLoadingProducts(false);
      }
    };
    fetchProducts();
  },[]);

  useEffect(() => {
    const fetchInvProducts = async () => {
      if (isGlobalAdmin && !selectedBranchId) {
        setInvProducts([]);
        setLoadingInventory(false);
        return;
      }
      setLoadingInventory(true);
      try{
        const dat = await getSaleProInvents(isGlobalAdmin ? Number(selectedBranchId) : undefined);
        const data = dat.filter(p => p.stock > 0);
        setInvProducts(data);
      }catch(err){
        setError('error al obtener Productos con inventarios');
        console.error(err);
      } finally{
        setLoadingInventory(false);
      }
    };
    fetchInvProducts();
  },[isGlobalAdmin, selectedBranchId]);

  const addToCart = (product) => {
    if (isGlobalAdmin && !selectedBranchId) {
      showAlert({
        title: 'Sucursal requerida',
        message: 'Selecciona la sucursal antes de agregar productos a la venta.',
        variant: 'warning'
      });
      return;
    }
    let sabores = "-";
    if (product.isIceCream) {
      setSelectedProduct(product);
      setShowFlavorModal(true);
    } else {
      // buscar si ya existe en el carrito
      const existingIndex = cart.findIndex((p) => p.name === product.name);
      if (existingIndex >= 0) {
        const newCart = [...cart];
        newCart[existingIndex].cantidad++;
        setCart(newCart);
      } else {
        setCart([...cart, { ...product, sabores, cantidad: 1 }]);
      }
    }
  };

  const removeFromCart = (index) => {
    setCart(prevCart => {
      return prevCart
        .map((item, i) => {
          if (i !== index) return item;

          // Los helados se eliminan completamente
          if (item.isIceCream) {
            return { ...item, cantidad: 0 };
          }

          // Los demás productos disminuyen en uno
          return {
            ...item,
            cantidad: item.cantidad - 1
          };
        })
        // Eliminar filas cuya cantidad llegó a cero
        .filter(item => item.cantidad > 0);
    });
  };

  const handleConfirmFlavors = (product, ballSelections, depot, extraBall = false) => {
    const sabores = ballSelections.map(b => `${b.flavor} (${b.balls})`).join(", ");
    setCart([
      ...cart,
      { ...product, cantidad: 1, ballSelections, sabores, extraBall, depotId: depot?.id || null, depotName: depot?.name || '' }
    ]);
  };

  const calculateTotal = () => {
    return cart.reduce((sum, item) => {
      const extraBallCharge = item.extraBall ? 0.5 : 0;
      return sum + (item.price + extraBallCharge) * item.cantidad;
    }, 0);
  };

  const getMandatoryAdditions = (item) => {
    if (!item.isIceCream) return [];

    const itemCode = item.code?.trim().toUpperCase();
    const additions = productExtras.filter(
      (addition) => addition.iceCreamCode?.trim().toUpperCase() === itemCode
    );

    return additions.map((addition) => ({
      code: addition.extraCode,
      name: addition.extraName || products.find(
        (p) => p.code?.trim().toUpperCase() === addition.extraCode?.trim().toUpperCase()
      )?.name || addition.extraCode,
      quantity: addition.quantity * item.cantidad
    }));
  };

  const handleSaveSale = () => runLockedSaleSave(async () => {
    try {
      if (isGlobalAdmin && !selectedBranchId) {
        await showAlert({
          title: 'Sucursal requerida',
          message: 'Selecciona la sucursal para esta venta.',
          variant: 'warning'
        });
        return;
      }
      if (cart.length === 0) {
        await showAlert({
          title: 'Venta vacía',
          message: 'Agrega al menos un producto a la venta.',
          variant: 'warning'
        });
        return;
      }
      const completedSaleId = salesWorkspace.activeId;
      const paymentResult = await showPrompt({
        title: 'Registrar venta',
        message: 'Selecciona el método de pago. Si es efectivo, ingresa el monto que pagó el cliente:',
        inputType: 'number',
        placeholder: '0.00',
        disabledPlaceholder: 'No requerido',
        acceptLabel: 'Aceptar',
        rejectLabel: 'Cancelar',
        optionsLabel: 'Método de pago',
        options: [
          { value: PAYMENT_METHOD.CASH, label: 'Efectivo' },
          {
            value: PAYMENT_METHOD.CARD,
            label: 'Tarjeta',
            hint: 'No es necesario ingresar el monto.',
            disableInput: true
          },
          {
            value: PAYMENT_METHOD.TRANSFER,
            label: 'Transferencia',
            hint: 'No es necesario ingresar el monto.',
            disableInput: true
          }
        ]
      });
      if (paymentResult === null) return;

      const payment = typeof paymentResult === 'object' ? paymentResult.value : paymentResult;
      const paymentMethod = typeof paymentResult === 'object'
        ? (paymentResult.option || PAYMENT_METHOD.CASH)
        : PAYMENT_METHOD.CASH;
      const cardPayment = paymentMethod === PAYMENT_METHOD.CARD;
      const transferPayment = paymentMethod === PAYMENT_METHOD.TRANSFER;
      const electronicPayment = cardPayment || transferPayment;
      const paymentFloat = electronicPayment ? 0 : parseFloat(payment);

      if (!electronicPayment && (Number.isNaN(paymentFloat) || paymentFloat <= 0)) {
        await showAlert({
          title: 'Monto inválido',
          message: 'Ingresa un monto válido mayor a 0.',
          variant: 'error'
        });
        return;
      }
      const salePayload = {
        items: cart.flatMap((item) => {
          let base = {
            product: { id: item.id },
            quantity: item.cantidad,
          };

          if (item.isIceCream && item.ballSelections) {
            base.ballSelections = item.ballSelections;
          }

          if(item.isIceCream && item.depotId){
            const depotItem = { product: { id: item.depotId }, quantity: 1, ignorePrice: true,};
            return [base, depotItem];
          }

          return base;
        }),
        ...(electronicPayment ? {} : { paymentAmount: paymentFloat }),
        cardPayment,
        transferPayment,
      };


      const branchId = isGlobalAdmin ? Number(selectedBranchId) : currentBranch?.id;
      if (!branchId) {
        await showAlert({
          title: 'Sucursal requerida',
          message: 'Tu usuario no tiene una sucursal asignada.',
          variant: 'error'
        });
        return;
      }
      const response = await runWithLoading(
        'Guardando...',
        () => saveSales(salePayload, isGlobalAdmin ? branchId : undefined)
      );
      console.log("Venta guardada:", response);

      const saleTotal = Number(response.totalAmount ?? calculateTotal());
      const salePayment = Number(response.paymentAmount ?? (electronicPayment ? saleTotal : paymentFloat));
      const saleChange = Number(response.changeAmount ?? (electronicPayment ? 0 : salePayment - saleTotal));
      setSaleInfo({
        total: saleTotal,
        payment: salePayment,
        change: saleChange,
        cardPayment: Boolean(response.cardPayment ?? cardPayment),
        transferPayment: Boolean(response.transferPayment ?? transferPayment),
      });
      completeActiveSale(completedSaleId);
      setShowModal(true);
    } catch (err) {
      console.error(err);
      await showAlert({
        title: 'Error',
        message: 'No se pudo guardar la venta. Inténtalo nuevamente.',
        variant: 'error'
      });
    }
  });

  if(loading) return <p className='text-center mt-10'>Cargando ventas...</p>
  if(error)   return <p className='text-center mt-10 text-red-500'>{error}</p>

  return (
    <div className="-mx-4 -mt-4 min-h-full w-auto max-w-none overflow-x-hidden bg-base-100 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      <h1 className="mb-5 text-xl font-bold sm:text-2xl">PANTALLA DE VENTAS</h1>

      <div className="mb-3 flex items-end gap-1 overflow-x-auto border-b border-base-300" role="tablist" aria-label="Ventas abiertas">
        {salesWorkspace.tabs.map((tab) => (
          <div
            key={tab.id}
            className={`flex min-w-32 items-center gap-1 border-b-2 pl-4 pr-1 py-2 text-sm font-medium transition-colors ${
              tab.id === salesWorkspace.activeId
                ? 'border-base-content text-base-content'
                : 'border-transparent text-base-content/65 hover:border-base-300 hover:text-base-content'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab.id === salesWorkspace.activeId}
              className="flex-1 text-left"
              onClick={() => setSalesWorkspace((workspace) => ({ ...workspace, activeId: tab.id }))}
            >
              <span>{tab.name}</span>
              {tab.cart.length > 0 && (
                <span className="ml-2 text-xs text-base-content/60">
                  {tab.cart.length} artículo{tab.cart.length === 1 ? '' : 's'}
                </span>
              )}
              {isGlobalAdmin && tab.cart.length > 0 && (
                <span className="block text-xs text-base-content/55">
                  {availableBranches.find((branch) => String(branch.id) === String(tab.branchId))?.name || 'Sucursal'}
                </span>
              )}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs px-1 text-base-content/60 hover:text-base-content"
              title={`Eliminar ${tab.name}`}
              aria-label={`Eliminar ${tab.name}`}
              onClick={(event) => requestDeleteTab(event, tab.id)}
            >
              <span aria-hidden="true" className="text-base leading-none">×</span>
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-ghost btn-sm mb-1"
          onClick={addSaleTab}
          title="Iniciar otra venta"
          aria-label="Iniciar otra venta"
        >
          <span aria-hidden="true" className="text-xl leading-none">+</span>
        </button>
      </div>

      <p className="mb-5 text-sm text-base-content/65">
        Sucursal de esta venta: <strong>{availableBranches.find((branch) => String(branch.id) === String(selectedBranchId))?.name || activeBranch?.name || currentBranch?.name || 'Selecciona una sucursal arriba'}</strong>
      </p>

      {/* Selección rápida de productos */}
      <div className="mb-6 space-y-5">
        <section aria-label="Productos / Helados">
          <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-base-content/55">
            Productos / Helados
          </h2>
          {iceCreamProducts.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {iceCreamProducts.map((product) => {
                const selected = isIceCreamChipSelected(product);
                return (
                  <button
                    key={product.id ?? product.name}
                    type="button"
                    aria-pressed={selected}
                    className={`pos-product-chip px-4 py-2 text-sm font-semibold ${selected ? 'pos-product-chip-active' : ''}`}
                    style={{ '--chip-color': iceCreamButtonColor }}
                    onClick={() => addToCart(product)}
                  >
                    {product.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-base-content/55">No hay helados disponibles.</p>
          )}
        </section>

        <section aria-label="Recipientes y toppings">
          <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-base-content/55">
            Recipientes y toppings
          </h2>
          {otherProducts.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {otherProducts.map((entry) => {
                const product = entry.product;
                const selected = isProductSelected(product);
                return (
                  <button
                    key={product.id ?? product.name}
                    type="button"
                    aria-pressed={selected}
                    className={`pos-product-chip px-4 py-2 text-sm font-semibold ${selected ? 'pos-product-chip-active' : ''}`}
                    style={{ '--chip-color': otherProductButtonColor }}
                    onClick={() => addToCart(product)}
                  >
                    {product.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-base-content/55">No hay recipientes ni toppings disponibles.</p>
          )}
        </section>
      </div>

      {/* Carrito */}
      <PaginatedTable
        data={cart}
        filasPorPagina={Math.max(cart.length, 1)}
        showPagination={false}
        enableSorting={false}
        columns={['PRODUCTO', 'SABORES', 'DEPÓSITO', 'CANTIDAD', 'PRECIO U', 'SUBTOTAL', 'ACCIONES']}
        emptyMessage="No hay productos en la venta."
        emptyIcon={<EmptyCartIcon />}
        containerClassName="w-full min-w-0 max-w-none p-0"
        tableWrapperClassName="pos-sale-table-card"
        tableClassName="table pos-sale-table min-w-[760px] text-sm"
        renderRow={(item, idx) => {
          const additions = getMandatoryAdditions(item);
          const unitPrice = item.price + (item.extraBall ? 0.5 : 0);

          return (
            <React.Fragment key={idx}>
              {/* Producto principal */}
              <tr>
                <td className="font-semibold">{item.name}</td>
                <td>{item.sabores}</td>
                <td>{item.depotName || '—'}</td>
                <td className="text-center">{item.cantidad}</td>
                <td className="text-right">${unitPrice.toFixed(2)}</td>
                <td className="text-right">${(unitPrice * item.cantidad).toFixed(2)}</td>
                <td className="text-center">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm border-slate-300 text-slate-600 hover:border-slate-400 hover:bg-slate-50"
                    onClick={() => removeFromCart(idx)}
                  >
                    {item.isIceCream ? 'Eliminar' : 'Quitar uno'}
                  </button>
                </td>
              </tr>

              {/* Productos adicionales obligatorios */}
              {additions.map((addition, additionIdx) => (
                <tr
                  key={`addition-${idx}-${additionIdx}`}
                  className="pos-sale-addition-row"
                >
                  <td className="pl-6">
                    <span className="mr-2 text-slate-400">↳</span>
                    {addition.name}
                    <span className="block text-xs text-slate-500">
                      Adicional obligatorio ({addition.code})
                    </span>
                  </td>
                  <td className="text-center">—</td>
                  <td className="text-center">—</td>
                  <td className="text-center">{addition.quantity}</td>
                  <td className="text-right">$0.00</td>
                  <td className="text-right font-medium">$0.00</td>
                  <td className="text-center text-slate-400">—</td>
                </tr>
              ))}
            </React.Fragment>
          );
        }}
        mobileRender={(item, idx) => {
          const additions = getMandatoryAdditions(item);
          const unitPrice = item.price + (item.extraBall ? 0.5 : 0);

          return (
            <article key={idx} className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 text-slate-800 shadow-sm">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-words font-semibold">{item.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Cantidad: {item.cantidad}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold">
                  ${(unitPrice * item.cantidad).toFixed(2)}
                </p>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Sabores</dt>
                  <dd className="break-words">{item.sabores || '—'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Depósito</dt>
                  <dd className="break-words">{item.depotName || '—'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Precio unitario</dt>
                  <dd>${unitPrice.toFixed(2)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Cantidad</dt>
                  <dd>{item.cantidad}</dd>
                </div>
              </dl>

              {additions.length > 0 && (
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Adicionales obligatorios
                  </p>
                  <ul className="mt-2 space-y-2 text-sm">
                    {additions.map((addition, additionIdx) => (
                      <li
                        key={`addition-${idx}-${additionIdx}`}
                        className="flex min-w-0 items-start justify-between gap-3 text-slate-600"
                      >
                        <div className="min-w-0">
                          <span className="break-words">{addition.name}</span>
                          <span className="block text-xs text-slate-400">
                            Adicional obligatorio ({addition.code})
                          </span>
                        </div>
                        <span className="shrink-0">x{addition.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-3 flex justify-end gap-2 border-t border-slate-200 pt-2">
                <button
                  type="button"
                  className="btn btn-outline btn-sm border-slate-300 text-slate-600 hover:border-slate-400 hover:bg-slate-50"
                  onClick={() => removeFromCart(idx)}
                >
                  {item.isIceCream ? 'Eliminar' : 'Quitar uno'}
                </button>
              </div>
            </article>
          );
        }}
      />

      {/* Total y botón guardar */}
      <div className="mt-5 flex flex-col items-end gap-3 sm:flex-row sm:items-center sm:justify-end">
        <h2 className="text-lg font-bold">
          Total: ${calculateTotal().toFixed(2)}
        </h2>

        {hasPermission('sales.create') && (
          <button
            type="button"
            className="btn btn-primary rounded-lg px-6"
            onClick={handleSaveSale}
            disabled={isSavingSale}
            aria-busy={isSavingSale}
          >
            {isSavingSale ? (
              <>
                <ButtonSpinner />
                Guardando...
              </>
            ) : 'Guardar Venta'}
          </button>
        )}
      </div>

      
      {showModal && saleInfo && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 md:p-8 w-full md:w-[50vw] h-auto md:min-h-[50vh] shadow-xl relative flex flex-col justify-center">

            {/* Título */}
            <h3 className="text-2xl md:text-3xl font-bold text-emerald-700 mb-8">
              Venta registrada con éxito ✅
            </h3>

            {/* Información de la venta */}
            <div className="space-y-6 text-lg md:text-2xl text-gray-700">
              <p>
                <strong>Total de la venta:</strong>{' '}
                ${saleInfo.total.toFixed(2)}
              </p>

              <p>
                <strong>Pagó con:</strong>{' '}
                ${saleInfo.payment.toFixed(2)}
              </p>

              <p>
                <strong>Cambio a devolver:</strong>{' '}
                ${saleInfo.change.toFixed(2)}
              </p>

              <p>
                <strong>Método de pago:</strong>{' '}
                {getPaymentMethodLabel(saleInfo)}
              </p>
            </div>

            {/* Botón cerrar */}
            <div className="flex justify-center mt-10">
              <button
                className="btn btn-neutral px-10"
                onClick={() => setShowModal(false)}
              >
                Cerrar
              </button>
            </div>

            {/* Icono cerrar */}
            <button
              className="absolute top-4 right-5 text-gray-500 hover:text-gray-800 text-3xl"
              onClick={() => setShowModal(false)}
            >
              &times;
            </button>

          </div>
        </div>
      )}


      {tabToDelete != null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
          onClick={cancelDeleteTab}
        >
          <div
            className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-sale-tab-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="delete-sale-tab-title" className="text-xl font-bold text-red-600">
              Eliminar venta
            </h3>
            <p className="mt-4 text-gray-700">
              ¿Seguro que quieres borrar <strong>{tabToDeleteData?.name || 'esta venta'}</strong>?
            </p>
            <p className="mt-2 text-sm text-gray-500">
              {tabToDeleteData?.cart?.length
                ? `Se perderán ${tabToDeleteData.cart.length} artículo${tabToDeleteData.cart.length === 1 ? '' : 's'} del carrito. `
                : 'Esta pestaña no tiene artículos. '}
              Esta acción no se puede deshacer.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100"
                onClick={cancelDeleteTab}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="px-4 py-2 rounded-lg border border-red-500 text-red-600 hover:bg-red-50"
                onClick={confirmDeleteTab}
              >
                Eliminar venta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🔹 Modal de selección de sabores */}
    <FlavorModal
      isOpen={showFlavorModal}
      onClose={() => setShowFlavorModal(false)}
      onConfirm={handleConfirmFlavors}
      product={selectedProduct}
      branchId={isGlobalAdmin ? Number(selectedBranchId) || undefined : undefined}
      isGlobalAdmin={isGlobalAdmin}
    />

    </div>
  );
};

export default Sales;
