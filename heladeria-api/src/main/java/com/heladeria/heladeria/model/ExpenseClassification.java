package com.heladeria.heladeria.model;

import com.fasterxml.jackson.annotation.JsonCreator;

import java.util.Locale;

public enum ExpenseClassification {
    SALARIOS("Salarios"),
    PAGOS("Pagos"),
    PRODUCTO("Producto"),
    OTROS("Otros");

    private final String label;

    ExpenseClassification(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }

    @JsonCreator
    public static ExpenseClassification fromValue(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        for (ExpenseClassification classification : values()) {
            if (classification.name().equals(normalized)
                    || classification.label.toUpperCase(Locale.ROOT).equals(normalized)) {
                return classification;
            }
        }
        throw new IllegalArgumentException("Clasificación de gasto inválida: " + value);
    }
}
