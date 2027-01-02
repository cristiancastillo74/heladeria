import React, { useEffect, useMemo, useState } from 'react'
import { deleteCylinder, getCylinder, saveCylinder } from '../services/cylinderService';
import PaginatedTable from '../component/PaginatedTable';
import { AddIcon, DeleteIcon, EditIcon, SaveIcon } from '../assets/icons';
import { matchesText } from '../utils/tableFilters';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import { useAuth } from '../context/AuthContext';
import { useLoadingEffect } from '../context/LoadingContext';

const Cylinders = () => {
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('cylinders.create');
    const canUpdate = hasPermission('cylinders.update');
    const canDelete = hasPermission('cylinders.delete');
    const [cylinders, setCylinders]             = useState([]);
    const [filters, setFilters]                 = useState({ flavor: '' });
    const [loading, setLoading]                 = useState(true);
    const [error, setError]                     = useState(null);
    const [isEditing, setIsEditing]             = useState(false);
    const [currentCylinder, setCurrentCylinder] = useState({flavor:"", estimatedBalls:"", purchasePrice:""});
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [isSaving, runLockedSave]             = useSubmitLock(isEditing ? 'Editando...' : 'Guardando...');
    const [isDeleting, runLockedDelete]         = useSubmitLock('Eliminando...');
    useLoadingEffect(loading, 'Cargando cilindros...');

    useEffect(() => {
        const fetchCylinders = async () =>{
            try{
                const data = await getCylinder();
                setCylinders(data);
                console.log(data);
            }catch(err){
                setError("error");
                console.log(err);
            } finally{
                setLoading(false);
            }
        };
        fetchCylinders();
    },[]);

    const openCreateModal = () =>{
        setCurrentCylinder({flavor:"", estimatedBalls:"", purchasePrice:""});
        setIsEditing(false);
        document.getElementById("cylinder_modal").showModal();
    };

    const openEditModal = (cylinder) =>{
        setCurrentCylinder(cylinder);
        setIsEditing(true);
        document.getElementById("cylinder_modal").showModal();
    };

    const handleSubmit = (e) =>{
        e.preventDefault();
        return runLockedSave(async () => {
            try{
                await saveCylinder(currentCylinder);
                const updated = await getCylinder();
                setCylinders(updated);
                document.getElementById("cylinder_modal").close();
                setCurrentCylinder({flavor:"", estimatedBalls:"", purchasePrice:""});
            }catch(err){
                console.log("error",err);
            }
        });
    };

    const openConfirmDelete = (id) => {
        setConfirmDeleteId(id);
        document.getElementById("delete_modal").showModal();
    }

    const confirmDelete = () => runLockedDelete(async () => {
          try {
            await deleteCylinder(confirmDeleteId);
            const updated = await getCylinder();
            setCylinders(updated);
            setConfirmDeleteId(null);
            document.getElementById("delete_modal").close();
          } catch (err) {
            console.error("Error al eliminar cylinder:", err);
          }
        });

    const filteredCylinders = useMemo(
        () => cylinders.filter((cylinder) => matchesText(cylinder.flavor, filters.flavor)),
        [cylinders, filters]
    );

    if(loading) return <p className='text-center mt-10'>Cargando cilindros...</p>
    if(error) return <p className='text-center mt-10 text-red-500'>{error}</p>

  
return (
  <div className="w-full min-w-0 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">

    {/* Encabezado */}
    <div className="mb-5">
      <h1 className="text-xl sm:text-2xl font-bold text-center sm:text-left">
        CILINDROS DE HELADO
      </h1>
    </div>

    {/* Tabla */}
    <div className="w-full min-w-0 overflow-x-auto">
      <PaginatedTable
        auditType="CylinderController:helados-cylinder"
        columns={[
          'ID',
          'SABOR',
          'PROMEDIO DE BOLAS',
          'PRECIO COMPRA',
          'ACCIONES'
        ]}
        data={filteredCylinders}
        filterTitle="Filtrar cilindros"
        filterFields={[
          { key: 'flavor', label: 'Sabor', type: 'text', placeholder: 'Buscar sabor...' }
        ]}
        filterValues={filters}
        onFilterApply={(nextFilters) => setFilters({ flavor: nextFilters.flavor || '' })}
        onFilterClear={() => setFilters({ flavor: '' })}
        renderRow={(cylinder) => (
          <tr key={cylinder.id} className="hover:bg-base-300">
            <td className="text-center">{cylinder.id}</td>
            <td className="text-center">{cylinder.flavor}</td>
            <td className="text-center">{cylinder.estimatedBalls}</td>
            <td className="text-center">
              {cylinder.purchasePrice == null
                ? '—'
                : `$ ${cylinder.purchasePrice}`}
            </td>

            <td>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                {canUpdate && (
                  <button
                    className="btn btn-outline btn-warning btn-sm"
                    title="Editar cilindro"
                    aria-label="Editar cilindro"
                    onClick={() => openEditModal(cylinder)}
                  >
                    <EditIcon className="w-5 h-5 text-current" />
                  </button>
                )}

                {canDelete && (
                  <button
                    className="btn btn-outline btn-error btn-sm"
                    title="Eliminar cilindro"
                    aria-label="Eliminar cilindro"
                    onClick={() => openConfirmDelete(cylinder.id)}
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
              CREAR CILINDRO
            </button>
          )
        }
        filasPorPagina={10}
        defaultSort={{ key: 'id', direction: 'desc' }}
        sortConfig={[
          { label: 'ID', key: 'id', type: 'number' },
          { label: 'SABOR', key: 'flavor', type: 'string' },
          { label: 'PROMEDIO DE BOLAS', key: 'estimatedBalls', type: 'number' },
          { label: 'PRECIO COMPRA', key: 'purchasePrice', type: 'number' }
        ]}
      />
    </div>

    {/* Modal crear / editar cilindro */}
    <dialog id="cylinder_modal" className="modal modal-middle">
      <div className="modal-box w-11/12 max-w-lg max-h-[90vh] overflow-y-auto">

        <h3 className="font-bold text-lg sm:text-xl">
          {isEditing ? "Editar Cilindro" : "Crear Cilindro"}
        </h3>

        <form
          className="mt-4 space-y-3"
          onSubmit={handleSubmit}
        >
          <div>
            <label className="label">
              <span className="label-text">Sabor</span>
            </label>
            <input
              type="text"
              placeholder="Ingrese el sabor"
              className="input input-bordered w-full"
              value={currentCylinder.flavor}
              onChange={(e) =>
                setCurrentCylinder({
                  ...currentCylinder,
                  flavor: e.target.value
                })
              }
              required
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
              required
              placeholder="Precio de compra"
              className="input input-bordered w-full"
              value={currentCylinder.purchasePrice ?? ''}
              onChange={(e) =>
                setCurrentCylinder({
                  ...currentCylinder,
                  purchasePrice: e.target.value
                })
              }
            />
          </div>

          <div>
            <label className="label">
              <span className="label-text">Estimado de bolas</span>
            </label>
            <input
              type="number"
              min="0"
              placeholder="Estimado de bolas"
              className="input input-bordered w-full"
              value={currentCylinder.estimatedBalls}
              onChange={(e) =>
                setCurrentCylinder({
                  ...currentCylinder,
                  estimatedBalls: e.target.value
                })
              }
            />
          </div>

          <div className="modal-action flex flex-col-reverse sm:flex-row">
            <button
              type="button"
              className="btn w-full sm:w-auto"
              onClick={() =>
                document.getElementById("cylinder_modal").close()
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
    <dialog id="delete_modal" className="modal modal-middle">
      <div className="modal-box w-11/12 max-w-md">

        <h3 className="font-bold text-lg text-red-500">
          Confirmar eliminación
        </h3>

        <p className="py-4">
          ¿Está seguro de que desea eliminar este cilindro?
        </p>

        <div className="modal-action flex flex-col-reverse sm:flex-row">
          <button
            className="btn w-full sm:w-auto"
            onClick={() => {
              setConfirmDeleteId(null);
              document.getElementById("delete_modal").close();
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
export default Cylinders