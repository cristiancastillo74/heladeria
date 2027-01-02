package com.heladeria.heladeria.service;

import com.heladeria.heladeria.model.Sale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDateTime;
import java.util.List;

public interface SaleService {

    public List<Sale> listarSale();
    public List<Sale> listarVentasPorSucursal(Long branchId);
    public List<Sale> listarVentasPorUsuario(Long userId);
    Page<Sale> listarVentasPorSucursal(Long branchId, Pageable pageable);
    Page<Sale> listarVentasPorUsuario(Long userId, Pageable pageable);
    Page<Sale> listarVentasPorSucursal(Long branchId, LocalDateTime startDate,
            LocalDateTime endDate, String username, String paymentMethod, Pageable pageable);
    Page<Sale> listarVentasPorUsuario(Long userId, LocalDateTime startDate,
            LocalDateTime endDate, String username, String paymentMethod, Pageable pageable);

    public Sale buscarSalePorId(Long idSale);

    public Sale guardarSale(Sale sale);

    public boolean eliminarSale(Long id);

    // Lógica de negocio extra
    Sale crearVenta(Sale sale, Long userId, Long branchId); //å procesa venta con ítems y totales
    Sale corregirVenta(Long saleId, Sale replacement);
    void eliminarVentaRestaurandoInventario(Long saleId);
    void cerrarDia(Long branchId); // cierra todas las ventas del día para una sucursal

}
