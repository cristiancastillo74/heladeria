package com.heladeria.heladeria.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SalesTrendPointDTO(LocalDate date, BigDecimal total, Long salesCount) {}