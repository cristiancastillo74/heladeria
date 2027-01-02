import React, { useState, useEffect } from "react";
import { getSaleCyInventDisponibles } from "../services/cyInventService";
import { getSaleProInvents } from "../services/proInventService";
import NumberStepper from "../component/NumberStepper";
import { showAlert } from "../component/DialogHost";
import { useLoadingEffect } from "../context/LoadingContext";


const FlavorModal = ({ isOpen, onClose, onConfirm, product, branchId, isGlobalAdmin = false }) => {
  const [cylinders, setCylinders] = useState([]);
  const [selections, setSelections] = useState([]);
  const [proInvents, setProInvents] = useState([]);
  const [selectedDepot, setSelectedDepot] = useState(null);
  const [extraBallEnabled, setExtraBallEnabled] = useState(false);
  const [pendingBalls, setPendingBalls] = useState(1);
  const [loadingCylinders, setLoadingCylinders] = useState(false);
  const [loadingProInvents, setLoadingProInvents] = useState(false);
  useLoadingEffect(loadingCylinders || loadingProInvents, 'Cargando sabores...');


  const ballsCount = product?.ballsPerUnit || 1;
  const isTriple = product?.code?.trim().toUpperCase() === 'TR';
  const requiredBalls = ballsCount + (isTriple && extraBallEnabled ? 1 : 0);
  const isIce = product?.code === 'SE' || product?.code === 'DO' || product?.code === 'TR';
  const selectedBalls = selections.reduce((sum, selection) => sum + (Number(selection.balls) || 0), 0);
  const visibleSelections = selectedBalls < requiredBalls
    ? [...selections, { cylinderId: null, balls: pendingBalls }]
    : selections;

  useEffect(() => {
    if (isOpen) {
      setSelectedDepot(null);
      setSelections([]);
      setExtraBallEnabled(false);
      setPendingBalls(1);

      setLoadingCylinders(true);
      const fetchCyInvents = async () => {
        try {
          const data = await getSaleCyInventDisponibles(branchId);
          //console.log('Cilindros disponibles:');
          //console.log(data);
          setCylinders(data);
        } catch (err) {
          console.log(err);
        } finally {
          setLoadingCylinders(false);
        }
      };
      fetchCyInvents();
    }
  }, [isOpen, branchId]);

  useEffect(() => {
    if (!isOpen || (isGlobalAdmin && !branchId)) {
      setLoadingProInvents(false);
      return;
    }
    setLoadingProInvents(true);
    const fetchProInvents = async () => {
      try {
        const data = await getSaleProInvents(branchId);
        const iceCreamCodes = ['BRQ', 'CON', 'V5', 'V8'];
        const filteredData = data.filter(p => iceCreamCodes.includes(p.product?.code) && p.stock > 0);
        console.log(filteredData);
        setProInvents(filteredData);
      } catch (err) {
        console.log(err);
      } finally {
        setLoadingProInvents(false);
      }
    };
    fetchProInvents();
  }, [isOpen, branchId, isGlobalAdmin]);

  const handleFlavorChange = (index, cylinderId) => {
    if (!cylinderId) {
      setSelections((current) => current.filter((_, selectionIndex) => selectionIndex !== index));
      return;
    }

    const updatedSelection = {
      cylinderId: Number(cylinderId),
      balls: index < selections.length ? selections[index].balls : pendingBalls
    };

    if (index < selections.length) {
      setSelections((current) => current.map((selection, selectionIndex) =>
        selectionIndex === index ? updatedSelection : selection
      ));
    } else {
      setSelections((current) => [...current, updatedSelection]);
      setPendingBalls(1);
    }
  };

  const handleBallsChange = (index, value) => {
    const otherBalls = selections.reduce((sum, selection, selectionIndex) =>
      selectionIndex === index ? sum : sum + (Number(selection.balls) || 0), 0);
    const maxBalls = Math.max(0, requiredBalls - otherBalls);
    const parsedBalls = value === '' ? 0 : Math.min(maxBalls, Math.max(1, parseInt(value, 10) || 1));

    if (index < selections.length) {
      setSelections((current) => current.map((selection, selectionIndex) =>
        selectionIndex === index ? { ...selection, balls: parsedBalls } : selection
      ));
    } else {
      setPendingBalls(parsedBalls);
    }
  };

  const handleExtraBallChange = (event) => {
    const enabled = event.target.checked;
    setExtraBallEnabled(enabled);

    if (!enabled) {
      setSelections((current) => {
        let remainingBalls = ballsCount;
        return current.map((selection) => {
          const balls = Math.min(Number(selection.balls) || 0, remainingBalls);
          remainingBalls -= balls;
          return { ...selection, balls };
        }).filter((selection) => selection.balls > 0);
      });
      setPendingBalls(1);
    }
  };

  const handleDepotChange = (e) => {
    setSelectedDepot(e.target.value ? parseInt(e.target.value) : null);
  };


  const handleConfirm = () => {
    const selected = selections.filter((selection) =>
      selection.cylinderId !== null && Number(selection.balls) > 0
    );

    const totalBalls = selected.reduce((sum, selection) => sum + (Number(selection.balls) || 0), 0);
    if (totalBalls !== requiredBalls) {
      showAlert({
        title: 'Selección incompleta',
        message: `Debes seleccionar ${requiredBalls} bola(s) 🍦`,
        variant: 'warning'
      });
      return;
    }

    if (isIce && !selectedDepot) {
      showAlert({
        title: 'Depósito requerido',
        message: 'Debes seleccionar un depósito para este producto.',
        variant: 'warning'
      });
      return;
    }

    // Obtener los nombres de los sabores
    const selectionsWithNames = selected.map(selection => {
      const cylinder = cylinders.find(
        c => Number(c.id) === Number(selection.cylinderId)
      );

      return {
        ...selection,
        flavor: cylinder?.cylinder?.flavor || 'Sabor desconocido'
      };
    });

    const selectedDepotObj = proInvents.find(p => p.product.id === selectedDepot);


    onConfirm(product, selectionsWithNames, {
      id: selectedDepot,
      name: selectedDepotObj?.product.name || ''
    }, extraBallEnabled);


    onClose();
  };


  if (!isOpen) return null;

  return (
    
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
      <div className="bg-white rounded-xl p-6 md:p-8 w-full md:w-[60vw] h-[85vh] md:h-[56vh] shadow-xl relative flex flex-col overflow-y-auto">

        {/* Título */}
        <h3 className="text-2xl md:text-3xl font-bold mb-8 text-gray-800">
          Seleccionar sabores para {product?.name}
        </h3>

        {/* Selección de sabores */}
        <div className="flex-1">
          {visibleSelections.map((sel, index) => {
            const selection = sel || { cylinderId: null, balls: 1 };
            const otherBalls = selections.reduce((sum, currentSelection, selectionIndex) =>
              selectionIndex === index ? sum : sum + (Number(currentSelection.balls) || 0), 0);
            const maxBallsForSelection = Math.max(1, requiredBalls - otherBalls);

            return (
              <div key={index} className="mb-6 flex gap-4 items-end">

                {/* Botón eliminar selección */}
                <div>
                  <label className="block text-base font-semibold mb-2 invisible">
                    Eliminar
                  </label>

                  {index < selections.length && selections.length > 1 && (
                    <button
                      className="rounded-lg border border-slate-300 px-3 py-3 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      onClick={() => {
                        const newSelections = selections.filter(
                          (_, i) => i !== index
                        );
                        setSelections(newSelections);
                      }}
                    >
                      &times;
                    </button>
                  )}
                </div>

                {/* Selector de sabor */}
                <div className="flex-1">
                  <label className="block text-lg font-semibold mb-2 text-gray-700">
                    Sabor {index + 1}
                  </label>

                  <select
                    className="border border-gray-300 rounded-lg px-4 py-3 w-full text-lg"
                    value={selection.cylinderId || ""}
                    onChange={(e) =>
                      handleFlavorChange(index, e.target.value)
                    }
                  >
                    <option value="">-- Seleccionar sabor --</option>

                    {cylinders.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.cylinder.flavor}
                      </option>
                    ))}
                  </select>
                </div>

                <NumberStepper
                  label="Bolas"
                  value={selection.balls ?? ''}
                  min={1}
                  max={maxBallsForSelection}
                  step={1}
                  onChange={(value) => handleBallsChange(index, value)}
                />

              </div>
            );
          })}

          {isTriple && (
            <label className="mt-6 flex items-center gap-3 text-gray-700">
              <input
                type="checkbox"
                className="checkbox"
                checked={extraBallEnabled}
                onChange={handleExtraBallChange}
              />
              <span>Agregar una bola extra (+$0.50)</span>
            </label>
          )}

          {/* Selección de depósito */}
          {isIce && (
            <div className="mt-8">
              <label className="block text-lg font-semibold mb-2 text-gray-700">
                Seleccionar depósito
              </label>

              <select
                className="border border-gray-300 rounded-lg px-4 py-3 w-full text-lg"
                value={selectedDepot || ""}
                onChange={handleDepotChange}
              >
                <option value="">Seleccionar el depósito</option>

                {proInvents.map((p) => (
                  <option key={p.id} value={p.product.id}>
                    {p.product.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Botones */}
        <div className="flex justify-end gap-4 mt-8 pt-4 border-t">
          <button
            className="rounded-lg border border-slate-300 px-6 py-3 text-lg font-semibold text-slate-700 hover:bg-slate-100"
            onClick={onClose}
          >
            Cancelar
          </button>

          <button
            className="rounded-lg bg-slate-800 px-6 py-3 text-lg font-semibold text-white hover:bg-slate-700"
            onClick={handleConfirm}
          >
            Confirmar
          </button>
        </div>

        {/* Cerrar modal */}
        <button
          className="absolute top-4 right-5 text-gray-500 hover:text-gray-800 text-3xl"
          onClick={onClose}
        >
          &times;
        </button>

      </div>
    </div>

  );
};

export default FlavorModal;
