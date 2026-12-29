package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.model.Expense;
import com.heladeria.heladeria.model.Branch;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.BranchRepository;
import com.heladeria.heladeria.repository.ExpenseRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.model.ExpenseClassification;
import com.heladeria.heladeria.model.TypeExpense;
import com.heladeria.heladeria.security.UserAccessService;
import com.heladeria.heladeria.service.ExpenseService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("helados")
@CrossOrigin(value = "*")
public class ExpenseController {

    @Autowired
    private ExpenseService expenseService;
    @Autowired
    private ExpenseRepository expenseRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private BranchRepository branchRepository;
    @Autowired
    private UserAccessService accessService;

    @GetMapping("/expenses")
    @PreAuthorize("hasAuthority('expenses.view')")
    public List<Expense> obtenerExpenses(Authentication authentication){
        User actor = getActor(authentication);
        return accessService.hasAllBranches(actor)
                ? expenseService.listarExpenses()
                : expenseRepository.findByBranch_Id(requireActorBranch(actor).getId());
    }

    @GetMapping("/expenses/{id}")
    @PreAuthorize("hasAuthority('expenses.view')")
    public ResponseEntity<Expense> obtenerExpenseById(@PathVariable Long id, Authentication authentication){
        Expense expense = findManageableExpense(id, getActor(authentication));
        return ResponseEntity.ok(expense);
    }

    @GetMapping("/expenses/typeExpenses")
    @PreAuthorize("hasAuthority('expenses.view')")
    public TypeExpense[] getType(){
        return TypeExpense.values();
    }

    @GetMapping("/expenses/classifications")
    @PreAuthorize("hasAuthority('expenses.view')")
    public ExpenseClassification[] getClassifications(){
        return ExpenseClassification.values();
    }

    @PostMapping("/expenses")
    @PreAuthorize("hasAnyAuthority('expenses.create','expenses.update')")
    public Expense guardarExpense(@RequestBody Expense expense, Authentication authentication){
        User actor = getActor(authentication);
        if (expense.getId() != null) {
            accessService.requirePermission(actor, "expenses.update");
            findManageableExpense(expense.getId(), actor);
        } else {
            accessService.requirePermission(actor, "expenses.create");
        }
        Branch branch = resolveBranch(actor, expense.getBranch() == null ? null : expense.getBranch().getId());
        expense.setUser(actor);
        expense.setBranch(branch);
        if (!accessService.hasPermission(actor, "expenses.date.manage")) {
            expense.setExpenseDate(LocalDate.now());
        }
        return expenseService.guardarExpense(expense);
    }

    @DeleteMapping("/expenses/{id}")
    @PreAuthorize("hasAuthority('expenses.delete')")
    public ResponseEntity<Void> deleteExpense(@PathVariable Long id, Authentication authentication){
        Expense expense = findManageableExpense(id, getActor(authentication));
        expenseRepository.delete(expense);
        return ResponseEntity.noContent().build();
    }

    private User getActor(Authentication authentication) {
        return accessService.actor(authentication);
    }

    private Branch requireActorBranch(User actor) {
        if (actor.getBranch() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "El usuario no tiene sucursal asignada");
        }
        return actor.getBranch();
    }

    private Branch resolveBranch(User actor, Long requestedBranchId) {
        if (!accessService.hasAllBranches(actor)) return requireActorBranch(actor);
        if (requestedBranchId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona una sucursal para el gasto");
        }
        return branchRepository.findById(requestedBranchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sucursal no encontrada"));
    }

    private Expense findManageableExpense(Long id, User actor) {
        Expense expense = expenseRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Gasto no encontrado"));
        if (!accessService.hasAllBranches(actor)) {
            Branch branch = requireActorBranch(actor);
            if (expense.getBranch() == null || !expense.getBranch().getId().equals(branch.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes acceder a gastos de otra sucursal");
            }
        }
        return expense;
    }
}
