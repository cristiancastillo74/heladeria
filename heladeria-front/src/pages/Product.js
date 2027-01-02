import React, { useEffect, useMemo, useState } from 'react'
import { deleteProduct, getProducts, saveProduct } from '../services/productService';
import PaginatedTable from '../component/PaginatedTable';
import { getCategories } from "../services/categoryService";
import { getProductStatuses } from '../services/adminConfigService';
import { EditIcon, DeleteIcon, SaveIcon, AddIcon} from '../assets/icons';
import { matchesOption, matchesText } from '../utils/tableFilters';
import { useAuth } from '../context/AuthContext';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import { useLoadingEffect } from '../context/LoadingContext';

const Products = () => {
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('products.create');
    const canUpdate = hasPermission('products.update');
    const canDelete = hasPermission('products.delete');
    const [products, setProducts]               = useState([]);
    const [loading, setLoading]                 = useState(true);
    const [error, setError]                     = useState(null);
    const [categories, setCategories]           = useState([]);
    const [filters, setFilters]                 = useState({ name: '', code: '', category: '' });
    const [activeTab, setActiveTab]             = useState('iceCream');
    const [productStatuses, setProductStatuses] = useState([]);
    const [currentProduct, setCurrentProduct]   = useState({ name: "", code: "", category: "", unitOfMeasure: "unidad", status: "", price: "", purchasePrice: "", isIceCream: false, ballsPerUnit: "" });
    const [isEditing, setIsEditing]             = useState(false); // false = crear, true = editar
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [isSaving, runLockedSave]             = useSubmitLock(isEditing ? 'Editando...' : 'Guardando...');
    const [isDeleting, runLockedDelete]         = useSubmitLock('Eliminando...');
    useLoadingEffect(loading, 'Cargando productos...');




    useEffect(() => {
        const fetchProducts = async () => {
            try{
                const data = await getProducts();
                setProducts(data);
                //console.log(data);
            } catch (err) {
                setError('error al obtenre los productos');
                console.error(err);
            } finally {
                setLoading(false)
            }
        };
        fetchProducts();
    }, []);

    useEffect(() => {
      getProductStatuses().then(setProductStatuses).catch((err) => console.error('Error al obtener estados:', err));
    }, []);

    // traer categorías
    useEffect(() => {
      const fetchCategories = async () => {
        try {
          const data = await getCategories();
          //console.log("categorías desde backend:", data);
          setCategories(data); 
        } catch (err) {
          console.error("Error al obtener categorías:", err);
        }
      };
      fetchCategories();
    }, []);


    const openCreateModal = () => {
      setCurrentProduct({ name: "", code: "", category: "", unitOfMeasure: "unidad", status: productStatuses[0] || 'ACTIVO', price: "", purchasePrice: "", isIceCream: false, ballsPerUnit: "" });
      setIsEditing(false);
      document.getElementById("product_modal").showModal();
    };

    const openEditModal = (product) => {
      setCurrentProduct({ ...product, unitOfMeasure: product.unitOfMeasure || 'unidad' });
      setIsEditing(true);
      document.getElementById("product_modal").showModal();
    };

    const handleSubmit = (e) => {
      e.preventDefault();
      return runLockedSave(async () => {
        try {
          await saveProduct(currentProduct); // tu backend decide si es update o create según tenga id
          const updated = await getProducts();
          setProducts(updated);
          const isIceCreamProduct = Boolean(currentProduct.isIceCream)
            || Number(currentProduct.ballsPerUnit || 0) > 0;
          setActiveTab(isIceCreamProduct ? 'iceCream' : 'others');
          document.getElementById("product_modal").close();
          setCurrentProduct({ name: "", code: "", category: "", unitOfMeasure: "unidad", status: productStatuses[0] || 'ACTIVO', price: "", purchasePrice: "", isIceCream: false, ballsPerUnit: "" });
        } catch (err) {
          console.error("Error al guardar producto:", err);
        }
      });
    };

    const openConfirmDelete = (id) => {
      setConfirmDeleteId(id);
      document.getElementById("confirm_delete_modal").showModal();
    };

    const confirmDelete = () => runLockedDelete(async () => {
      try {
        await deleteProduct(confirmDeleteId);
        const updated = await getProducts();
        setProducts(updated);
        setConfirmDeleteId(null);
        document.getElementById("confirm_delete_modal").close();
      } catch (err) {
        console.error("Error al eliminar producto:", err);
      }
    });

    const categoryOptions = useMemo(() => {
      const options = new Set(categories.filter(Boolean));
      products.forEach((product) => {
        if (product.category) options.add(product.category);
      });
      return Array.from(options).sort((a, b) =>
        String(a).localeCompare(String(b), 'es', { sensitivity: 'base' })
      );
    }, [categories, products]);

    const filteredProducts = useMemo(() => products.filter((product) =>
      matchesText(product.name, filters.name)
      && matchesText(product.code, filters.code)
      && matchesOption(product.category, filters.category)
    ), [products, filters]);

    const isIceCreamProduct = (product) =>
      Boolean(product?.isIceCream) || Number(product?.ballsPerUnit || 0) > 0;

    const iceCreamProducts = useMemo(
      () => filteredProducts.filter((product) => isIceCreamProduct(product)),
      [filteredProducts]
    );

    const otherProducts = useMemo(
      () => filteredProducts.filter((product) => !isIceCreamProduct(product)),
      [filteredProducts]
    );

    const displayedProducts = activeTab === 'iceCream' ? iceCreamProducts : otherProducts;
    const showBallsColumn = activeTab === 'iceCream';

    if(loading) return <p className='text-center mt-10'>Cargando productos...</p>
    if(error)   return <p className='text-center mt-10 text-red-500'>{error}</p>

  
return (
  <div className="w-full min-w-0 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">

    {/* Encabezado */}
    <div className="flex flex-col gap-3 mb-5 sm:flex-row sm:items-center sm:justify-between">
      <h1 className="text-xl sm:text-2xl font-bold text-center sm:text-left">
        PRODUCTOS
      </h1>
    </div>

    {/* Tabs por tipo de producto */}
    <div role="tablist" className="tabs tabs-bordered mb-4" aria-label="Tipo de producto">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'iceCream'}
        className={`tab ${activeTab === 'iceCream' ? 'tab-active' : ''}`}
        onClick={() => setActiveTab('iceCream')}
      >
        <span>Helados</span>
        <span aria-hidden="true" className="badge badge-sm ml-2">{iceCreamProducts.length}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'others'}
        className={`tab ${activeTab === 'others' ? 'tab-active' : ''}`}
        onClick={() => setActiveTab('others')}
      >
        <span>Otros productos</span>
        <span aria-hidden="true" className="badge badge-sm ml-2">{otherProducts.length}</span>
      </button>
    </div>

    {/* Tabla */}
    <div className="w-full min-w-0 overflow-x-auto">
      <PaginatedTable
        key={activeTab}
        auditType="ProductController:helados-product"
        columns={[
          'ID',
          'PRODUCTO',
          'CODIGO',
          'ESTADO',
          '¿ES HELADO?',
          'CATEGORIA',
          'UNIDAD DE MEDIDA',
          'PRECIO VENTA',
          'PRECIO COMPRA',
          ...(showBallsColumn ? ['BOLAS POR UNI'] : []),
          'ACCIONES'
        ]}
        data={displayedProducts}
        emptyMessage={activeTab === 'iceCream'
          ? 'No hay productos tipo helado para mostrar.'
          : 'No hay otros productos para mostrar.'}
        filterTitle="Filtrar productos"
        filterFields={[
          { key: 'name', label: 'Producto', type: 'text', placeholder: 'Buscar producto...' },
          { key: 'code', label: 'Código', type: 'text', placeholder: 'Buscar código...' },
          { key: 'category', label: 'Categoría', type: 'select', options: categoryOptions, allLabel: 'Todas las categorías' }
        ]}
        filterValues={filters}
        onFilterApply={(nextFilters) => setFilters({
          name: nextFilters.name || '',
          code: nextFilters.code || '',
          category: nextFilters.category || ''
        })}
        onFilterClear={() => setFilters({ name: '', code: '', category: '' })}
        renderRow={(product) => (
          <tr key={product.id} className="hover:bg-base-300">
            <td className="text-center">{product.id}</td>
            <td className="text-center">{product.name}</td>
            <td className="text-center">{product.code}</td>
            <td className="text-center">{product.status || 'ACTIVO'}</td>
            <td className="text-center">
              {product.isIceCream ? "Sí" : "No"}
            </td>
            <td className="text-center">{product.category}</td>
            <td className="text-center">{product.unitOfMeasure || 'unidad'}</td>
            <td className="text-center">$ {product.price}</td>
            <td className="text-center">
              {product.purchasePrice == null
                ? '—'
                : `$ ${product.purchasePrice}`}
            </td>
            {showBallsColumn && (
              <td className="text-center">{product.ballsPerUnit}</td>
            )}

            <td>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                {canUpdate && (
                  <button
                    className="btn btn-outline btn-warning btn-sm"
                    title="Editar producto"
                    aria-label="Editar producto"
                    onClick={() => openEditModal(product)}
                  >
                    <EditIcon className="w-5 h-5 text-current" />
                  </button>
                )}

                {canDelete && (
                  <button
                    className="btn btn-outline btn-error btn-sm"
                    title="Eliminar producto"
                    aria-label="Eliminar producto"
                    onClick={() => openConfirmDelete(product.id)}
                  >
                    <DeleteIcon className="w-5 h-5 text-current" />
                  </button>
                )}
              </div>
            </td>
          </tr>
        )}
        extraAction={
          canCreate && (
            <button
              className="btn btn-outline btn-primary w-full sm:w-auto"
              onClick={openCreateModal}
            >
              <AddIcon className="w-5 h-5 text-current" />
              CREAR PRODUCTO
            </button>
          )
        }
        filasPorPagina={10}
        defaultSort={{ key: 'id', direction: 'desc' }}
        sortConfig={[
          { label: 'ID', key: 'id', type: 'number' },
          { label: 'PRODUCTO', key: 'name', type: 'string' },
          { label: 'CODIGO', key: 'code', type: 'string' },
          { label: 'ESTADO', key: 'status', type: 'string' },
          { label: '¿ES HELADO?', key: 'isIceCream', type: 'string' },
          { label: 'CATEGORIA', key: 'category', type: 'string' },
          { label: 'UNIDAD DE MEDIDA', key: 'unitOfMeasure', type: 'string' },
          { label: 'PRECIO VENTA', key: 'price', type: 'number' },
          { label: 'PRECIO COMPRA', key: 'purchasePrice', type: 'number' },
          ...(showBallsColumn
            ? [{ label: 'BOLAS POR UNI', key: 'ballsPerUnit', type: 'number' }]
            : [])
        ]}
      />
    </div>

    {/* Modal crear / editar producto */}
    <dialog id="product_modal" className="modal modal-middle">
      <div className="modal-box w-11/12 max-w-lg max-h-[90vh] overflow-y-auto">
        <h3 className="font-bold text-lg sm:text-xl">
          {isEditing ? "Editar Producto" : "Nuevo Producto"}
        </h3>

        <form
          className="mt-4 space-y-3"
          onSubmit={handleSubmit}
        >
          <div>
            <label className="label">
              <span className="label-text">Nombre del producto</span>
            </label>
            <input
              type="text"
              placeholder="Nombre"
              className="input input-bordered w-full"
              value={currentProduct.name}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  name: e.target.value
                })
              }
              required
            />
          </div>

          <div>
            <label className="label">
              <span className="label-text">Código</span>
            </label>
            <input
              type="text"
              placeholder="Código"
              className="input input-bordered w-full"
              value={currentProduct.code}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  code: e.target.value
                })
              }
            />
          </div>

          <div>
            <label className="label">
              <span className="label-text">Categoría</span>
            </label>
            <select
              className="select select-bordered w-full"
              value={currentProduct.category}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  category: e.target.value
                })
              }
              required
            >
              <option value="">Seleccione Categoría</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">
              <span className="label-text">Unidad de medida</span>
            </label>
            <input
              type="text"
              list="product-unit-measure-options"
              placeholder="Ej. unidad, cilindro, paquete"
              className="input input-bordered w-full"
              value={currentProduct.unitOfMeasure ?? ''}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  unitOfMeasure: e.target.value
                })
              }
              required
            />
            <datalist id="product-unit-measure-options">
              <option value="unidad" />
              <option value="cilindro" />
              <option value="paquete" />
              <option value="caja" />
              <option value="bolsa" />
              <option value="docena" />
              <option value="libra" />
            </datalist>
          </div>

          <div>
            <label className="label">
              <span className="label-text">Estado</span>
            </label>
            <select
              className="select select-bordered w-full"
              value={currentProduct.status || 'ACTIVO'}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  status: e.target.value
                })
              }
              required
            >
              {productStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">
              <span className="label-text">Precio de venta</span>
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Precio de venta"
              className="input input-bordered w-full"
              value={currentProduct.price}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  price: e.target.value
                })
              }
            />
          </div>

          <div>
            <label className="label">
              <span className="label-text">Precio de compra</span>
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Precio de compra"
              className="input input-bordered w-full"
              required
              value={currentProduct.purchasePrice ?? ''}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  purchasePrice: e.target.value
                })
              }
            />
          </div>

          <div>
            <label className="label">
              <span className="label-text">Bolas por unidad</span>
            </label>
            <input
              type="number"
              min="0"
              placeholder="Bolas por unidad"
              className="input input-bordered w-full"
              value={currentProduct.ballsPerUnit}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  ballsPerUnit: e.target.value
                })
              }
            />
          </div>

          <label className="flex items-center gap-3 cursor-pointer py-2">
            <input
              type="checkbox"
              className="checkbox"
              checked={currentProduct.isIceCream}
              onChange={(e) =>
                setCurrentProduct({
                  ...currentProduct,
                  isIceCream: e.target.checked
                })
              }
            />
            <span className="label-text">¿Es helado?</span>
          </label>

          <div className="modal-action flex flex-col-reverse sm:flex-row">
            <button
              type="button"
              className="btn w-full sm:w-auto"
              onClick={() =>
                document.getElementById("product_modal").close()
              }
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="btn btn-success w-full sm:w-auto"
              disabled={isSaving}
              aria-busy={isSaving}
            >
              {isSaving && <ButtonSpinner />}
              {isSaving ? "Guardando..." : isEditing ? "Actualizar" : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </dialog>

    {/* Modal confirmar eliminación */}
    <dialog id="confirm_delete_modal" className="modal modal-middle">
      <div className="modal-box w-11/12 max-w-md">
        <h3 className="font-bold text-lg text-red-500">
          Confirmar eliminación
        </h3>

        <p className="py-4">
          ¿Está seguro de que desea eliminar este producto?
        </p>

        <div className="modal-action flex flex-col-reverse sm:flex-row">
          <button
            className="btn w-full sm:w-auto"
            onClick={() => {
              setConfirmDeleteId(null);
              document.getElementById("confirm_delete_modal").close();
            }}
          >
            Cancelar
          </button>

          <button
            className="btn btn-error w-full sm:w-auto"
            onClick={confirmDelete}
            disabled={isDeleting}
            aria-busy={isDeleting}
          >
            {isDeleting && <ButtonSpinner />}
            {isDeleting ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </div>
    </dialog>

  </div>
);

};
export default Products;
