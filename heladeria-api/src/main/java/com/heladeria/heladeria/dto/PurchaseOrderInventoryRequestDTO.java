package com.heladeria.heladeria.dto;

import java.util.List;

public record PurchaseOrderInventoryRequestDTO(List<Long> itemIds) {}
