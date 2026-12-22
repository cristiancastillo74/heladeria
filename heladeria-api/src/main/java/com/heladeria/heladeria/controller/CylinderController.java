package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.model.Cylinder;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.security.UserAccessService;
import com.heladeria.heladeria.service.CylinderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("helados")
@CrossOrigin(value = "*")
public class CylinderController {

    @Autowired
    private CylinderService cylinderService;

    @Autowired
    private UserAccessService accessService;

    @GetMapping("/cylinder")
    @PreAuthorize("hasAnyAuthority('cylinders.view','cylinder-inventory.view','sales.create')")
    public List<Cylinder> obtenerCylinder(){
        return cylinderService.listarCylinder();
    }

    @PostMapping("/cylinder")
    public Cylinder guardarCylinder(@RequestBody Cylinder cylinder, Authentication authentication){
        User actor = accessService.actor(authentication);
        accessService.requirePermission(actor,
                cylinder.getId() == null ? "cylinders.create" : "cylinders.update");
        return cylinderService.guardarCylinder(cylinder);
    }

    @GetMapping("/cylinder/{id}")
    @PreAuthorize("hasAnyAuthority('cylinders.view','cylinder-inventory.view','sales.create')")
    public ResponseEntity<Cylinder> obtenerCylinderById(@PathVariable Long id){
        Cylinder cylinder = cylinderService.obtenerCylinderPorId(id);
        if( cylinder == null){
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(cylinder);
    }

    @DeleteMapping("cylinder/{id}")
    @PreAuthorize("hasAuthority('cylinders.delete')")
    public ResponseEntity<Void> deleteCylinderById(@PathVariable Long id){
        boolean eliminado = cylinderService.eliminarCylinder(id);
        if(!eliminado){
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.noContent().build();
    }
}
