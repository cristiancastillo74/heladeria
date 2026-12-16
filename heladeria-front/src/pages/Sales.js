import React, { useEffect, useRef, useState } from "react";
import { saveSales } from "../services/saleService";
import { getProducts } from "../services/productService";
import FlavorModal from "./FlavorModals";
import { getSaleProInvents } from "../services/proInventService";
import { getUserBranches } from "../services/userService";
import { DeleteIcon } from '../assets/icons';
import { useAuth } from "../context/AuthContext";


const HELADO_ADICIONALES = {
  VT: [
    { code: "DVT", quantity: 1 }
  ],
  PI: [
    { code: "BRQ", quantity: 1 },
    { code: "MIEL", quantity: 1 }
  ],
  H14: [
    { code: "BRQ", quantity: 2 },
    { code: "MIEL", quantity: 1 }
  ],
  H12: [
    { code: "BRQ", quantity: 3 },
    { code: "MIEL", quantity: 1 }
  ],
  BA: [
    { code: "RBA", quantity: 1 }
  ]
};

const Sales = () => {
  const [salesWorkspace, setSalesWorkspace] = useState({
    tabs: [{ id: 1, name: 'Venta 1', cart: [], branchId: '' }],
    activeId: 1
  });
  const nextSaleId = useRef(2);
  const activeSale = salesWorkspace.tabs.find((tab) => tab.id === salesWorkspace.activeId);
  const cart = activeSale?.cart || [];
  const selectedBranchId = activeSale?.branchId || '';
  const [products, setProducts]               = useState([]);
  const [InvProducts, setInvProducts]         = useState([]);
  const [error, setError]                     = useState(null);
  const [loading, setLoading]                 = useState(true);
  const [showModal, setShowModal]             = useState(false);
  const [saleInfo, setSaleInfo]               = useState(null);
  const [showFlavorModal, setShowFlavorModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [branches, setBranches] = useState([]);
  const { currentUser, currentBranch } = useAuth();
  const isGlobalAdmin = currentUser?.role === 'ADMIN_GLOBAL';

  const setCart = (nextCart) => {
    setSalesWorkspace((workspace) => ({
      ...workspace,
      tabs: workspace.tabs.map((tab) => {
        if (tab.id !== workspace.activeId) return tab;
        const cartValue = typeof nextCart === 'function' ? nextCart(tab.cart) : nextCart;
        return { ...tab, cart: cartValue };
      })
    }));
  };

  const addSaleTab = () => {
    const id = nextSaleId.current++;
    setSalesWorkspace((workspace) => ({
      tabs: [...workspace.tabs, { id, name: `Venta ${id}`, cart: [], branchId: '' }],
      activeId: id
    }));
  };

  const completeActiveSale = (completedId) => {
    setSalesWorkspace((workspace) => {
      const tabs = workspace.tabs.filter((tab) => tab.id !== completedId);
      if (tabs.length === 0) {
        const id = nextSaleId.current++;
        const newTab = { id, name: `Venta ${id}`, cart: [], branchId: '' };
        return { tabs: [newTab], activeId: newTab.id };
      }

      return {
        tabs,
        activeId: workspace.activeId === completedId ? tabs[0].id : workspace.activeId
      };
    });
  };



  
  useEffect(() => {
    if (isGlobalAdmin) {
      getUserBranches().then(setBranches).catch((err) => {
        setError('No se pudieron cargar las sucursales');
        console.error(err);
      });
    }
  }, [isGlobalAdmin]);

  useEffect(() => {
    const fetchProducts = async () => {
      try{
        const data = await getProducts();
        setProducts(data);
      }catch(err){
        setError('error al obtener Productos');
        console.error(err);
      } finally{
        setLoading(false);
      }
    };
    fetchProducts();
  },[]);

  useEffect(() => {
    const fetchInvProducts = async () => {
      if (isGlobalAdmin && !selectedBranchId) {
        setInvProducts([]);
        return;
      }
      try{
        const dat = await getSaleProInvents(isGlobalAdmin ? Number(selectedBranchId) : undefined);
        const data = dat.filter(p => p.stock > 0);
        setInvProducts(data);
      }catch(err){
        setError('error al obtener Productos con inventarios');
        console.error(err);
      } finally{
        setLoading(false);
      }
    };
    fetchInvProducts();
  },[isGlobalAdmin, selectedBranchId]);

  const addToCart = (product) => {
    if (isGlobalAdmin && !selectedBranchId) {
      alert('Selecciona la sucursal antes de agregar productos a la venta.');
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

    const additions = HELADO_ADICIONALES[item.code?.trim().toUpperCase()] || [];

    return additions.map((addition) => {
      const product = products.find(
        (p) => p.code?.trim().toUpperCase() === addition.code
      );

      return {
        code: addition.code,
        name: product?.name || addition.code,
        quantity: addition.quantity * item.cantidad
      };
    });
  };

  const handleSaveSale = async () => {
    try {
      if (isGlobalAdmin && !selectedBranchId) {
        alert('Selecciona la sucursal para esta venta.');
        return;
      }
      if (cart.length === 0) {
        alert('Agrega al menos un producto a la venta.');
        return;
      }
      const completedSaleId = salesWorkspace.activeId;
      const payment = prompt("Ingrese el monto que pagó el cliente:");
      const paymentFloat = parseFloat(payment);

      if (isNaN(paymentFloat) || paymentFloat <= 0) {
        alert("Monto inválido");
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
        paymentAmount: paymentFloat,
      };


      const branchId = isGlobalAdmin ? Number(selectedBranchId) : currentBranch?.id;
      if (!branchId) {
        alert('Tu usuario no tiene una sucursal asignada.');
        return;
      }
      const response = await saveSales(salePayload, isGlobalAdmin ? branchId : undefined);
      console.log("Venta guardada:", response);

      setSaleInfo({
        total: response.totalAmount || calculateTotal(), // depende de tu API
        payment: response.paymentAmount || paymentFloat,
        change: response.changeAmount || (paymentFloat - calculateTotal()),
      });
      completeActiveSale(completedSaleId);
      setShowModal(true);
    } catch (err) {
      console.error(err);
      alert("Error al guardar la venta ❌");
    }
  };

  if(loading) return <p className='text-center mt-10'>Cargando Productos..</p>
  if(error)   return <p className='text-center mt-10 text-red-500'>{error}</p>

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold mb-4">Pantalla de Ventas</h1>

      <div className="mb-6 flex items-end gap-1 overflow-x-auto border-b border-base-300" role="tablist" aria-label="Ventas abiertas">
        {salesWorkspace.tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === salesWorkspace.activeId}
            className={`min-w-32 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              tab.id === salesWorkspace.activeId
                ? 'border-primary text-primary'
                : 'border-transparent text-base-content/65 hover:border-base-300 hover:text-base-content'
            }`}
            onClick={() => setSalesWorkspace((workspace) => ({ ...workspace, activeId: tab.id }))}
          >
            <span>{tab.name}</span>
            {tab.cart.length > 0 && (
              <span className="ml-2 text-xs text-base-content/60">
                {tab.cart.length} artículo{tab.cart.length === 1 ? '' : 's'}
              </span>
            )}
          </button>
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

      {isGlobalAdmin && <label className="form-control mb-6 max-w-sm">
        <span className="label-text mb-1">Sucursal de la venta</span>
        <select
          className="select select-bordered"
          required
          value={selectedBranchId}
          onChange={(event) => {
            const branchId = event.target.value;
            setSalesWorkspace((workspace) => ({
              ...workspace,
              tabs: workspace.tabs.map((tab) => tab.id === workspace.activeId
                ? { ...tab, branchId, cart: [] }
                : tab)
            }));
          }}
        >
          <option value="">Selecciona una sucursal</option>
          {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select>
      </label>}

      {/* Botones de productos tipo Helados*/}
      <div className="flex gap-2 flex-wrap mb-6">
        {products.map((p) => (
          p.isIceCream && (
            <button
              key={p.name}
              className="px-4 py-2 bg-green-600 text-white rounded-lg"
              onClick={() => addToCart(p)}
            >
              {p.name}
            </button>
        )))}
      </div>

      {/* Botones de otros productos */}
      <div className="flex gap-2 flex-wrap mb-6">
        {InvProducts.map((p) => (
          !p.product.isIceCream && (
            <button
              key={p.product.name}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg"
              onClick={() => addToCart(p.product)}
            >
              {p.product.name}
            </button>
        )))}
      </div>

      {/* Carrito */}
      <table className="w-full border">
        <thead>
          <tr>
            <th className="border p-2">Producto</th>
            <th className="border p-2">Sabores</th>
            <th className="border p-2">Depósito</th>
            <th className="border p-2">Cantidad</th>
            <th className="border p-2">Precio U</th>
            <th className="border p-2">Subtotal</th>
            <th className="border p-2">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {cart.map((item, idx) => {
            const additions = getMandatoryAdditions(item);

            return (
              <React.Fragment key={idx}>

                {/* Producto principal */}
                <tr className="bg-white">
                  <td className="border p-2 font-semibold">
                    {item.name}
                  </td>

                  <td className="border p-2">
                    {item.sabores}
                  </td>

                  <td className="border p-2">
                    {item.depotName || '—'}
                  </td>

                  <td className="border p-2 text-center">
                    {item.cantidad}
                  </td>

                  <td className="border p-2 text-right">
                    ${(item.price + (item.extraBall ? 0.5 : 0)).toFixed(2)}
                  </td>

                  <td className="border p-2 text-right">
                    ${((item.price + (item.extraBall ? 0.5 : 0)) * item.cantidad).toFixed(2)}
                  </td>

                  <td className="border p-2 text-center">
                    <button
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                      onClick={() => removeFromCart(idx)}
                    >
                      {item.isIceCream ? 'Eliminar' : '(−)'}
                    </button>
                  </td>
                </tr>

                {/* Productos adicionales obligatorios */}
                {additions.map((addition, additionIdx) => (
                  <tr
                    key={`addition-${idx}-${additionIdx}`}
                    className="bg-gray-50 text-gray-600"
                  >
                    <td className="border p-2 pl-6">
                      <span className="text-gray-400 mr-2">↳</span>
                      {addition.name}

                      <span className="block text-xs text-gray-400 ml-5">
                        Adicional obligatorio ({addition.code})
                      </span>
                    </td>

                    <td className="border p-2 text-center">—</td>

                    <td className="border p-2 text-center">—</td>

                    <td className="border p-2 text-center">
                      {addition.quantity}
                    </td>

                    <td className="border p-2 text-right">
                      $0.00
                    </td>

                    <td className="border p-2 text-right font-medium text-green-600">
                      $0.00
                    </td>

                    <td className="border p-2 text-center text-gray-400">
                      —
                    </td>
                  </tr>
                ))}

              </React.Fragment>
            );
          })}
        </tbody>
      </table>

      {/* Total */}
      <h2 className="mt-4 text-lg font-bold">
        Total: ${calculateTotal().toFixed(2)}
      </h2>

      {/* Botón guardar */}
      <button
        className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg"
        onClick={handleSaveSale}
      >
        Guardar Venta
      </button>

      
      {showModal && saleInfo && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 md:p-8 w-full md:w-[50vw] h-auto md:min-h-[50vh] shadow-xl relative flex flex-col justify-center">

            {/* Título */}
            <h3 className="text-2xl md:text-3xl font-bold text-green-700 mb-8">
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
            </div>

            {/* Botón cerrar */}
            <div className="flex justify-center mt-10">
              <button
                className="px-10 py-4 bg-green-600 text-white rounded-lg text-xl font-semibold hover:bg-green-700"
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
