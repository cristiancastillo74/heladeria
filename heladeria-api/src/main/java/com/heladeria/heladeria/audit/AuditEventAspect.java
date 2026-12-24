package com.heladeria.heladeria.audit;

import com.heladeria.heladeria.audit.AuditDetailService;
import com.heladeria.heladeria.audit.AuditDetailService.AuditContext;
import com.heladeria.heladeria.audit.AuditDetailService.AuditEntry;
import com.heladeria.heladeria.service.AuditEventService;
import jakarta.servlet.http.HttpServletRequest;
import java.lang.reflect.Method;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PatchMapping;

@Aspect
@Component
public class AuditEventAspect {
    private static final Logger logger = LoggerFactory.getLogger(AuditEventAspect.class);
    private static final Pattern ID_SEGMENT = Pattern.compile("(?:^|/)(\\d+)(?:/|$)");
    private final AuditEventService auditEventService;
    private final AuditDetailService auditDetailService;

    public AuditEventAspect(AuditEventService auditEventService, AuditDetailService auditDetailService) {
        this.auditEventService = auditEventService;
        this.auditDetailService = auditDetailService;
    }

    @Around("@annotation(org.springframework.web.bind.annotation.PostMapping) || "
            + "@annotation(org.springframework.web.bind.annotation.PutMapping) || "
            + "@annotation(org.springframework.web.bind.annotation.PatchMapping) || "
            + "@annotation(org.springframework.web.bind.annotation.DeleteMapping)")
    public Object auditSuccessfulMutation(ProceedingJoinPoint joinPoint) throws Throwable {
        AuditContext preContext = null;
        try {
            preContext = captureContext(joinPoint);
        } catch (RuntimeException exception) {
            logger.error("No se pudo capturar el estado previo de auditoría", exception);
        }
        Object result = joinPoint.proceed();
        try {
            recordMutation(joinPoint, result, preContext);
        } catch (RuntimeException exception) {
            logger.error("No se pudo guardar evento de auditoría", exception);
        }
        return result;
    }

    private AuditContext captureContext(ProceedingJoinPoint joinPoint) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) return null;
        ServletRequestAttributes attributes = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attributes == null) return null;
        HttpServletRequest request = attributes.getRequest();
        Method method = ((MethodSignature) joinPoint.getSignature()).getMethod();
        String controllerName = method.getDeclaringClass().getSimpleName();
        String routeKey = normalizedPath(request.getRequestURI()).replace("/", "-").replaceFirst("^-", "");
        return auditDetailService.capture(controllerName, routeKey, request,
                joinPoint.getArgs(), authentication.getName());
    }

    private void recordMutation(ProceedingJoinPoint joinPoint, Object result, AuditContext preContext) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) return;

        ServletRequestAttributes attributes = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attributes == null) return;
        HttpServletRequest request = attributes.getRequest();
        Method method = ((MethodSignature) joinPoint.getSignature()).getMethod();
        String controllerName = method.getDeclaringClass().getSimpleName();
        String routeKey = normalizedPath(request.getRequestURI()).replace("/", "-").replaceFirst("^-", "");
        String targetType = controllerName + ":" + routeKey;
        String targetId = objectId(unwrap(result));
        if (targetId == null) targetId = pathId(request.getRequestURI());
        if (targetId == null) targetId = findArgumentId(joinPoint.getArgs());
        if (targetId == null) targetId = "collection";

        String verb = methodVerb(method, joinPoint.getArgs());
        String operation = verb + " " + moduleName(controllerName);
        AuditEntry auditEntry = auditDetailService.describe(preContext, routeKey, request,
                joinPoint.getArgs(), result);
        if (auditEntry != null && auditEntry.operation() != null) {
            operation = auditEntry.operation();
        }
        String details = auditEntry == null ? null : auditEntry.details();
        String endpoint = request.getMethod() + " " + request.getRequestURI();
        Long branchId = requestBranchId(request);
        if (branchId == null) branchId = findBranchId(joinPoint.getArgs());
        if (branchId == null) branchId = findBranchId(new Object[] {unwrap(result)});
        auditEventService.record(targetType, targetId, operation, endpoint,
                authentication.getName(), branchId, details);
    }

    private Object unwrap(Object value) {
        return value instanceof ResponseEntity<?> response ? response.getBody() : value;
    }

    private String normalizedPath(String path) {
        String normalized = path.replaceAll("/\\d+(?=/|$)", "");
        return normalized.length() > 1 && normalized.endsWith("/")
                ? normalized.substring(0, normalized.length() - 1)
                : normalized;
    }

    private String pathId(String path) {
        Matcher matcher = ID_SEGMENT.matcher(path);
        String id = null;
        while (matcher.find()) id = matcher.group(1);
        return id;
    }

    private String findArgumentId(Object[] arguments) {
        for (Object argument : arguments) {
            String id = objectId(argument);
            if (id != null) return id;
        }
        return null;
    }

    private String objectId(Object value) {
        if (value == null) return null;
        for (String methodName : new String[] {"getId", "getIdUser", "id"}) {
            try {
                Method accessor = value.getClass().getMethod(methodName);
                Object id = accessor.invoke(value);
                if (id != null) return String.valueOf(id);
            } catch (ReflectiveOperationException ignored) {
                continue;
            }
        }
        return null;
    }

    private Long requestBranchId(HttpServletRequest request) {
        String branchId = request.getParameter("branchId");
        if (branchId == null || branchId.isBlank()) return null;
        try {
            return Long.valueOf(branchId);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private Long findBranchId(Object[] values) {
        for (Object value : values) {
            if (value == null) continue;
            for (String accessorName : new String[] {"getBranchId", "branchId"}) {
                try {
                    Object branchId = value.getClass().getMethod(accessorName).invoke(value);
                    if (branchId instanceof Number number) return number.longValue();
                } catch (ReflectiveOperationException ignored) {
                    continue;
                }
            }
            for (String accessorName : new String[] {"getBranch", "branch"}) {
                try {
                    Object branch = value.getClass().getMethod(accessorName).invoke(value);
                    String branchId = objectId(branch);
                    if (branchId != null) return Long.valueOf(branchId);
                } catch (ReflectiveOperationException | NumberFormatException ignored) {
                    continue;
                }
            }
        }
        return null;
    }

    private String methodVerb(Method method, Object[] arguments) {
        if (method.isAnnotationPresent(DeleteMapping.class)) return "ELIMINAR";
        if (method.isAnnotationPresent(PutMapping.class) || method.isAnnotationPresent(PatchMapping.class)) return "ACTUALIZAR";
        if (method.isAnnotationPresent(PostMapping.class) && findArgumentId(arguments) != null) return "ACTUALIZAR";
        return "REGISTRAR";
    }

    private String moduleName(String controllerName) {
        return switch (controllerName) {
            case "ProductInventoryController" -> "INVENTARIO DE PRODUCTOS";
            case "CylinderInventoryController" -> "INVENTARIO DE HELADOS";
            case "ProductController" -> "PRODUCTOS";
            case "CylinderController" -> "CILINDROS";
            case "ExpenseController" -> "GASTOS";
            case "UserManagementController" -> "USUARIOS";
            case "SaleController" -> "VENTAS";
            case "PurchaseOrderController" -> "PEDIDOS";
            case "AdminConfigurationController" -> "CONFIGURACIÓN";
            case "AuthController" -> "ACCESO";
            default -> controllerName.replace("Controller", "").replaceAll("([a-z])([A-Z])", "$1 $2").toUpperCase();
        };
    }
}