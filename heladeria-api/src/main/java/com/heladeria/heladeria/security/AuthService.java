package com.heladeria.heladeria.security;

import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final JwtUtil jwtUtil;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public String login(String username, String password) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("Usuario no encontrado"));

        if (!passwordEncoder.matches(password, user.getPassword())) {
            throw new RuntimeException("Contraseña incorrecta");
        }

        String primaryRole = user.getRoles() == null ? "NO_ROLE" : user.getRoles().stream()
                .filter(role -> role != null)
                .map(role -> role.getCode())
                .sorted()
                .findFirst()
                .orElse("NO_ROLE");
        return jwtUtil.generateToken(user.getUsername(), primaryRole);
    }
}
