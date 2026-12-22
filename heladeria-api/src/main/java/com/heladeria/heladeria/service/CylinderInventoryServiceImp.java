package com.heladeria.heladeria.service;

import com.heladeria.heladeria.model.CylinderInventory;
import com.heladeria.heladeria.model.Expense;
import com.heladeria.heladeria.model.Status;
import com.heladeria.heladeria.repository.CylinderInventoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class CylinderInventoryServiceImp implements CylinderInventoryService{

    @Autowired
    private CylinderInventoryRepository cylinderInventoryRepository;

    @Override
    public List<CylinderInventory> obtenerCylinderInventory() {
        return cylinderInventoryRepository.findAll();
    }


    public List<CylinderInventory> obtenerCylinderInventoryNoEmpty(){
        return cylinderInventoryRepository.findByStatusNot(Status.CYLINDER_VACIO);
    }

    public List<CylinderInventory> obtenerCylinderInventoryDisponiblesCondicional(Long branchId) {
        // 1. Traer todos menos los vacíos
        List<CylinderInventory> todos = cylinderInventoryRepository.findByStatusNot(Status.CYLINDER_VACIO);
        if (branchId != null) {
            todos = todos.stream()
                    .filter(inventory -> inventory.getBranch() != null
                            && branchId.equals(inventory.getBranch().getId()))
                    .toList();
        }

        // 2. Agrupar por sabor
        Map<String, List<CylinderInventory>> agrupadoPorSabor = todos.stream()
                .collect(Collectors.groupingBy(cy -> cy.getCylinder().getFlavor()));

        List<CylinderInventory> resultado = new ArrayList<>();

        for (Map.Entry<String, List<CylinderInventory>> entry : agrupadoPorSabor.entrySet()) {
            List<CylinderInventory> cilindrosDelSabor = entry.getValue();

            // Si hay cilindros con contenido disponible, priorizarlos
            List<CylinderInventory> conContenido = cilindrosDelSabor.stream()
                    .filter(cy -> cy.getFraction() != null && cy.getFraction() > 0)
                    .toList();
            List<CylinderInventory> candidatos = conContenido.isEmpty()
                    ? cilindrosDelSabor
                    : conContenido;

            // Solo se muestra un cilindro por sabor para registrar la venta
            java.util.Optional<CylinderInventory> enUso = candidatos.stream()
                    .filter(cy -> cy.getStatus() == Status.CYLINDER_EN_USO)
                    .min(java.util.Comparator
                            .comparingDouble((CylinderInventory cy) -> cy.getFraction() == null
                                    ? Double.MAX_VALUE : cy.getFraction())
                            .thenComparing(CylinderInventory::getId,
                                    java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder())));

            if (enUso.isPresent()) {
                resultado.add(enUso.get());
                continue;
            }

            candidatos.stream()
                    .min(java.util.Comparator
                            .comparing((CylinderInventory cy) ->
                                    cy.getStatus() == Status.CILINDRO_OTRO ? 0 : 1)
                            .thenComparing(CylinderInventory::getCreatedAt,
                                    java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder()))
                            .thenComparing(CylinderInventory::getId,
                                    java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder())))
                    .ifPresent(resultado::add);
        }

        return resultado;
    }


    @Override
    public CylinderInventory guardarCylinderInventory(CylinderInventory cylinderInventory) {
        if (cylinderInventory.getFraction() == null
                || cylinderInventory.getFraction() < 0
                || cylinderInventory.getFraction() > 1) {
            throw new IllegalArgumentException("El porcentaje del cilindro debe estar entre 0 y 100");
        }

        if (cylinderInventory.getId() == null) {
            // Es nuevo, asignar createdAt y updatedAt
            cylinderInventory.setCreatedAt(LocalDateTime.now());
            //cylinderInventory.setUpdatedAt(LocalDateTime.now());
        } else {
            // Es update, solo actualizar updatedAt
            // Para conservar createdAt original, buscar el registro actual
            CylinderInventory original = cylinderInventoryRepository.findById(cylinderInventory.getId())
                    .orElseThrow(() -> new RuntimeException("Expense no encontrado"));

            cylinderInventory.setCreatedAt(original.getCreatedAt()); // conservar createdAt
            cylinderInventory.setUpdatedAt(LocalDateTime.now());
        }
        return cylinderInventoryRepository.save(cylinderInventory);
    }

    @Override
    public CylinderInventory buscarPorIdCylinderInventory(Long id) {
        CylinderInventory cylinderInventory = cylinderInventoryRepository.findById(id).orElse(null);
        return cylinderInventory;
    }

    @Override
    public boolean eliminarCylinderInventory(Long id) {
        Optional<CylinderInventory> cylinderInventory = cylinderInventoryRepository.findById(id);
        if(cylinderInventory.isPresent()){
            cylinderInventoryRepository.delete(cylinderInventory.get());
            return true;
        }
        return false;
    }

    @Override
    public List<CylinderInventory> getByBranch(Long branchId) {
        return cylinderInventoryRepository.findByBranch_Id(branchId);
    }
}
