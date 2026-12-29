package com.heladeria.heladeria.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "system_branding")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class SystemBranding {
    public static final long SINGLETON_ID = 1L;

    @Id
    private Long id = SINGLETON_ID;

    @Column(nullable = false, length = 120)
    private String systemName;

    @Column(nullable = false, length = 160)
    private String tabTitle;

    @Column(nullable = false, length = 7)
    private String primaryColor;

    @Column(length = 7)
    private String iceCreamButtonColor;

    @Column(length = 7)
    private String otherProductButtonColor;

    @Column(columnDefinition = "LONGTEXT")
    private String sidebarIcon;

    @Column(columnDefinition = "LONGTEXT")
    private String favicon;
}
