import React, { useEffect, useMemo, useState } from 'react'
import { deleteCyInvent, getCyInvent, saveInvent } from '../services/cyInventService';
import PaginatedTable from '../component/PaginatedTable';
import { AddIcon, DeleteIcon, EditIcon, SaveIcon } from '../assets/icons';
import { getStatus } from '../services/statusService';
import { getCylinder } from '../services/cylinderService';
import { useAuth } from '../context/AuthContext';
import { getCylinderTypes } from '../services/adminConfigService';
import { matchesNumber, matchesOption, matchesText } from '../utils/tableFilters';


  const CyInvent = () => {

    const [cyInvents, setCyInvents]             = useState([]);
    const [statusOptions, setStatusOptions]     = useState([]);
    const [cylinders, setCylinders]             = useState([]);
    const [cylinderTypes, setCylinderTypes]     = useState([]);
    const [loading, setLoading]                 = useState(true);
    const [error,   setError]                   = useState(null);
    const [currentCyInvent, setCurrentInvent]   = useState({ fraction:"", status:"", branch:null, cylinder:null});
    const [isEditing, setIsEditing]             = useState(false);
    const { currentUser, activeBranch, activeBranchId, hasPermission } = useAuth();
    const canCreate = hasPermission('cylinder-inventory.create');
    const canUpdate = hasPermission('cylinder-inventory.update');
    const canDelete = hasPermission('cylinder-inventory.delete');
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [filters, setFilters]                 = useState({ flavor: '', status: '', usage: '' });
    

    useEffect(() =>{
      const fetchCylinder = async () =>{
        try{
          const data = await getCylinder();
          setCylinders(data);
        }catch(error){
          setError("error")
          console.log('error',error);
        }
      };
      fetchCylinder();
    },[]);

    useEffect(() => {
      const fetchStatus = async () =>{
        try{
          const data = await getStatus();
          setStatusOptions(data);
          //console.log(data);
        }catch(err){
          setError("error");
          console.log(err);
        }
      };
      fetchStatus();
    }, []);

    useEffect(() => {
      getCylinderTypes().then(setCylinderTypes).catch((err) => {
        setError('No se pudieron cargar los tipos de cilindro');
        console.error(err);
      });
    }, []);

    useEffect (() =>{
    const fetchCyInvents = async () =>{
        try{
          const data = await getCyInvent();
          setCyInvents(data);
          console.log(data);
        }catch(err){
          setError("error");
          console.log(err);
        } finally{
          setLoading(false);
        }
      };
      fetchCyInvents();
    },[]);

    const openCreateModal = () =>{
      setCurrentInvent({ fraction:"", status:"" ,user: currentUser,branch: activeBranch || null,cylinder:null});
        setIsEditing(false);
        document.getElementById("cyInvent_modal").showModal();
    };

    const openEditModal = (cyInvent) =>{
      setCurrentInvent({...cyInvent,user: currentUser,branch: cyInvent.branch || activeBranch || null});
      setIsEditing(true);
      document.getElementById('cyInvent_modal').showModal();
    };

    const openDeleteModal = (id) => {
      setConfirmDeleteId(id);
      document.getElementById('delete_modal').showModal();
    };


    const handleSubmit = async (e) =>{
            e.preventDefault();
          const branchForInventory = currentCyInvent.id ? currentCyInvent.branch : activeBranch;
          if (!currentCyInvent.cylinder?.id || !branchForInventory?.id) return;
            try{
                const inventoryToSave = {
                  ...(currentCyInvent.id ? { id: currentCyInvent.id } : {}),
                  cylinder: { id: currentCyInvent.cylinder.id },
                  branch: { id: Number(branchForInventory.id) },
                  user: currentUser ? { idUser: currentUser.id } : null,
                  status: currentCyInvent.status,
                  fraction: Number(currentCyInvent.fraction)
                };
                await saveInvent(inventoryToSave);
                const updated = await getCyInvent();
                setCyInvents(updated);
                document.getElementById("cyInvent_modal").close();
                setCurrentInvent({ fraction:"", status:"",user: null,branch:null, cylinder:null});
            }catch(err){
                console.error("Error al guardar inventario de cilindro:", err.response?.data || err.message);
            }
        };

    const confirmDelete = async () => {
      try{
        await deleteCyInvent(confirmDeleteId);
        const update = await getCyInvent();
        setCyInvents(update);
        setConfirmDeleteId(null);
        document.getElementById('delete_modal').close();
      }catch(err){
        console.error('error al eliminar',err);
      }
    };


    const visibleCyInvents = useMemo(
      () => cyInvents.filter((item) => !activeBranchId || String(item.branch?.id) === String(activeBranchId)),
      [cyInvents, activeBranchId]
    );

    const statusFilterOptions = useMemo(() => {
      const options = new Set(statusOptions.filter(Boolean));
      visibleCyInvents.forEach((item) => {
        if (item.status) options.add(item.status);
      });
      return Array.from(options);
    }, [statusOptions, visibleCyInvents]);

    const filteredCyInvents = useMemo(() => visibleCyInvents.filter((item) =>
      matchesText(item.cylinder?.flavor, filters.flavor)
      && matchesOption(item.status, filters.status)
      && matchesNumber(Number(item.fraction) * 100, filters.usage, 0.05)
    ), [visibleCyInvents, filters]);

    if(loading) return <p className='text-center mt-10'>Cargando Inventario de Cilindros</p>
    if(error) return <p className='text-center mt-10 text-red-500'>{error}</p>


  
return (
  <div className="w-full min-w-0 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">

    {/* Encabezado */}
    <div className="flex flex-col gap-3 mb-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-center sm:text-left">
          Inventario de helados
        </h1>
        <p className="text-sm text-gray-500 text-center sm:text-left mt-1">
          Administración del inventario de cilindros por sucursal
        </p>
      </div>
    </div>

    {/* Tabla */}
    <div className="w-full min-w-0 overflow-x-auto">
      <PaginatedTable
        auditType="CylinderInventoryController:helados-cyInventory"
        columns={[
          'ID',
          'SABOR',
          'ESTADO',
          'USO %',
          'SUCURSAL',
          'FECHA DE COMPRA',
          'ACCIONES'
        ]}
        data={filteredCyInvents}
        filterTitle="Filtrar inventario de helados"
        filterFields={[
          { key: 'flavor', label: 'Sabor', type: 'text', placeholder: 'Buscar sabor...' },
          { key: 'status', label: 'Estado', type: 'select', options: statusFilterOptions, allLabel: 'Todos los estados' },
          { key: 'usage', label: 'Uso (%)', type: 'number', step: '0.1', placeholder: 'Ej. 28.9' }
        ]}
        filterValues={filters}
        onFilterApply={(nextFilters) => setFilters({
          flavor: nextFilters.flavor || '',
          status: nextFilters.status || '',
          usage: nextFilters.usage || ''
        })}
        onFilterClear={() => setFilters({ flavor: '', status: '', usage: '' })}
        renderRow={(cyInvent) => (
          <tr key={cyInvent.id} className="hover:bg-base-300">
            <td className="text-center">{cyInvent.id}</td>
            <td className="text-center">{cyInvent.cylinder.flavor}</td>
            <td className="text-center">{cyInvent.status}</td>
            <td className="text-center">
              {cyInvent.fraction * 100} %
            </td>
            <td className="text-center">
              {cyInvent.branch?.name || 'Sin sucursal'}
            </td>
            <td className="text-center whitespace-nowrap">
              {new Date(cyInvent.createdAt).toLocaleDateString()}
            </td>
            <td>
              <div className="flex flex-col sm:flex-row gap-2 justify-center min-w-[150px]">
                {canUpdate && (
                  <button
                    className="btn btn-outline btn-warning btn-sm"
                    title="Editar inventario"
                    aria-label="Editar inventario"
                    onClick={() => openEditModal(cyInvent)}
                  >
                    <EditIcon className="w-5 h-5" />
                  </button>
                )}

                {canDelete && (
                  <button
                    className="btn btn-outline btn-error btn-sm"
                    title="Eliminar inventario"
                    aria-label="Eliminar inventario"
                    onClick={() => openDeleteModal(cyInvent.id)}
                  >
                    <DeleteIcon className="w-5 h-5" />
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
              <AddIcon className="w-5 h-5" />
              Registrar Inventario
            </button>
          )
        }
        filasPorPagina={10}
        defaultSort={{ key: 'id', direction: 'desc' }}
        sortConfig={[
          { label: 'ID', key: 'id', type: 'number' },
          { label: 'SABOR', key: 'name', type: 'string' },
          { label: 'ESTADO', key: 'code', type: 'string' },
          { label: 'FECHA DE CREACIÓN', key: 'createdAt', type: 'date' },
          { label: 'FECHA DE MODIFICACIÓN', key: 'updatedAt', type: 'date' },
          { label: 'FECHA DE COMPRA', key: 'createdAt', type: 'date' },
        ]}
      />
    </div>

    {/* Modal de registro y edición */}
    <dialog className="modal modal-middle" id="cyInvent_modal">
      <div className="modal-box w-11/12 max-w-lg max-h-[90vh] overflow-y-auto">

        <h3 className="font-bold text-lg sm:text-xl">
          {isEditing
            ? "Editar Inventario"
            : "Registrar Inventario de Cilindros"}
        </h3>

        <form className="mt-4 space-y-4" onSubmit={handleSubmit}>

          <div>
            <label className="label">
              <span className="label-text font-medium">Sabor de helado</span>
            </label>
            <select
              className="select select-bordered w-full"
              required
              value={currentCyInvent.cylinder?.id || ""}
              onChange={(e) => {
                const selectedId = parseInt(e.target.value);
                const selectedCylinder =
                  cylinders.find(c => c.id === selectedId) || null;

                setCurrentInvent({
                  ...currentCyInvent,
                  cylinder: selectedCylinder
                });
              }}
            >
              <option value="">--Seleccione un sabor de Helado--</option>
              {cylinders.map((cylinder) => (
                <option key={cylinder.id} value={cylinder.id}>
                  {cylinder.flavor}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded border border-base-300 p-3 text-sm">
            <span className="text-base-content/65">Sucursal de trabajo:</span>{' '}
            <strong>{(isEditing ? currentCyInvent.branch : activeBranch)?.name || 'Selecciona una sucursal arriba'}</strong>
          </div>

          <div>
            <label className="label">
              <span className="label-text font-medium">Estado</span>
            </label>
            <select
              className="select select-bordered w-full"
              required
              value={currentCyInvent.status}
              onChange={(e) =>
                setCurrentInvent({
                  ...currentCyInvent,
                  status: e.target.value
                })
              }
            >
              <option value="">-- Selecciona un estado --</option>
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">
              <span className="label-text font-medium">
                {currentCyInvent.status === 'CILINDRO_OTRO'
                  ? 'Porcentaje real del recipiente'
                  : 'Tipo de cilindro'}
              </span>
            </label>
            {currentCyInvent.status === 'CILINDRO_OTRO' ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  className="input input-bordered w-full"
                  required
                  min="0"
                  max="100"
                  step="0.1"
                  value={currentCyInvent.fraction === '' || currentCyInvent.fraction == null
                    ? ''
                    : Number(currentCyInvent.fraction) * 100}
                  onChange={(e) =>
                    setCurrentInvent({
                      ...currentCyInvent,
                      fraction: e.target.value === '' ? '' : Number(e.target.value) / 100
                    })
                  }
                />
                <span>%</span>
              </div>
            ) : (
              <select
                className="select select-bordered w-full"
                required
                value={currentCyInvent.fraction}
                onChange={(e) =>
                  setCurrentInvent({
                    ...currentCyInvent,
                    fraction: e.target.value
                  })
                }
              >
                <option value="">-- Selecciona el tipo de cilindro --</option>
                {cylinderTypes.map((type) => (
                  <option key={type.id} value={type.fraction}>
                    {type.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Información del usuario */}
          <div className="bg-base-200 rounded-lg p-3 text-sm space-y-2">
            <p>
              <strong>Usuario:</strong>{' '}
              {currentUser?.firstName} {currentUser?.lastName}
            </p>
            <p>
              <strong>Sucursal seleccionada:</strong>{' '}
              {currentCyInvent.branch?.name || 'Selecciona una sucursal'}
            </p>
          </div>

          {/* Acciones */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              className="btn w-full sm:w-auto"
              onClick={() =>
                document.getElementById("cyInvent_modal").close()
              }
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="btn btn-success w-full sm:w-auto"
            >
              {isEditing ? "Editar" : "Guardar"}
            </button>
          </div>

        </form>
      </div>
    </dialog>

    {/* Modal de eliminación */}
    <dialog className="modal modal-middle" id="delete_modal">
      <div className="modal-box w-11/12 max-w-md">

        <h3 className="font-bold text-lg text-red-500">
          Confirmar eliminación
        </h3>

        <p className="py-4 text-sm sm:text-base">
          ¿Está seguro de que desea eliminar este cilindro del inventario?
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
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
          >
            Eliminar
          </button>
        </div>

      </div>
    </dialog>

  </div>
);

}

export default CyInvent