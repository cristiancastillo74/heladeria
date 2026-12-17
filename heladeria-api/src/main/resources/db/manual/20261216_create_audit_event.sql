CREATE TABLE IF NOT EXISTS audit_event (
    id BIGINT NOT NULL AUTO_INCREMENT,
    target_type VARCHAR(220) NOT NULL,
    target_id VARCHAR(100) NOT NULL,
    operation VARCHAR(40) NOT NULL,
    endpoint VARCHAR(300) NOT NULL,
    actor_username VARCHAR(100) NOT NULL,
    actor_name VARCHAR(180) NOT NULL,
    branch_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    INDEX idx_audit_target_time (target_type, target_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;