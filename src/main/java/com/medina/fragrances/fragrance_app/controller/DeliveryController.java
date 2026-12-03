package com.medina.fragrances.fragrance_app.controller;

import com.medina.fragrances.fragrance_app.model.Pedido;
import com.medina.fragrances.fragrance_app.model.Usuario;
import com.medina.fragrances.fragrance_app.service.PedidoService;
import com.medina.fragrances.fragrance_app.service.UsuarioService;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Controller
@RequestMapping("/delivery")
public class DeliveryController {

    private final PedidoService pedidoService;
    private final UsuarioService usuarioService;

    public DeliveryController(PedidoService pedidoService, UsuarioService usuarioService) {
        this.pedidoService = pedidoService;
        this.usuarioService = usuarioService;
    }

    @GetMapping({ "", "/" })
    public String dashboard(HttpSession session, Model model) {
        Optional<Usuario> usuarioOpt = obtenerDeliverySesion(session);
        if (usuarioOpt.isEmpty()) {
            return "redirect:/login?redirect=/delivery";
        }

        List<Pedido> enviados = pedidoService.listarPorEstado("ENVIADO").stream()
                .sorted(Comparator.comparing(Pedido::getId, Comparator.nullsLast(Integer::compareTo)).reversed())
                .toList();
        List<Pedido> entregados = pedidoService.listarPorEstado("ENTREGADO");

        long porCobrarContraEntrega = enviados.stream()
                .filter(p -> p.getMetodoPago() != null && p.getMetodoPago().toLowerCase().contains("contra"))
                .count();

        model.addAttribute("delivery", usuarioOpt.get());
        model.addAttribute("pedidosEnviados", enviados);
        model.addAttribute("totalPorEntregar", enviados.size());
        model.addAttribute("totalEntregados", entregados.size());
        model.addAttribute("porCobrarContraEntrega", porCobrarContraEntrega);
        return "delivery/dashboard";
    }

    @PostMapping("/pedidos/{id}/entregar")
    public String marcarEntregado(@PathVariable Integer id,
                                  HttpSession session,
                                  RedirectAttributes redirectAttributes) {
        if (obtenerDeliverySesion(session).isEmpty()) {
            return "redirect:/login?redirect=/delivery";
        }

        Optional<Pedido> pedidoOpt = pedidoService.buscarPorId(id);
        if (pedidoOpt.isEmpty()) {
            redirectAttributes.addFlashAttribute("mensajeError", "No se encontró el pedido #" + id + ".");
            return "redirect:/delivery";
        }

        Pedido pedido = pedidoOpt.get();
        if (!"ENVIADO".equals(pedido.getEstado())) {
            redirectAttributes.addFlashAttribute("mensajeError",
                    "Solo se pueden entregar pedidos que estén en estado ENVIADO.");
            return "redirect:/delivery";
        }

        pedidoService.actualizarEstado(id, "ENTREGADO");
        redirectAttributes.addFlashAttribute("mensajeExito",
                "Pedido #" + id + " marcado como ENTREGADO correctamente.");
        return "redirect:/delivery";
    }

    @GetMapping("/historial")
    public String historial(HttpSession session, Model model) {
        Optional<Usuario> usuarioOpt = obtenerDeliverySesion(session);
        if (usuarioOpt.isEmpty()) {
            return "redirect:/login?redirect=/delivery/historial";
        }

        List<Pedido> entregados = pedidoService.listarPorEstado("ENTREGADO").stream()
                .sorted(Comparator.comparing(Pedido::getId, Comparator.nullsLast(Integer::compareTo)).reversed())
                .toList();

        model.addAttribute("delivery", usuarioOpt.get());
        model.addAttribute("pedidosEntregados", entregados);
        return "delivery/historial";
    }

    @GetMapping("/perfil")
    public String perfil(HttpSession session, Model model) {
        Optional<Usuario> usuarioOpt = obtenerDeliverySesion(session);
        if (usuarioOpt.isEmpty()) {
            return "redirect:/login?redirect=/delivery/perfil";
        }

        model.addAttribute("delivery", usuarioOpt.get());
        return "delivery/perfil";
    }

    @PostMapping("/perfil")
    public String actualizarPerfil(@RequestParam String nombre,
                                   @RequestParam String telefono,
                                   @RequestParam String direccion,
                                   HttpSession session,
                                   RedirectAttributes redirectAttributes) {
        Optional<Usuario> usuarioOpt = obtenerDeliverySesion(session);
        if (usuarioOpt.isEmpty()) {
            return "redirect:/login?redirect=/delivery/perfil";
        }

        if (nombre == null || nombre.isBlank() || telefono == null || !telefono.matches("\\d{9}")
                || direccion == null || direccion.isBlank()) {
            redirectAttributes.addFlashAttribute("mensajeError",
                    "Verifica tu nombre, teléfono (9 dígitos) y dirección.");
            return "redirect:/delivery/perfil";
        }

        Usuario actualizado = usuarioService.actualizarPerfil(
                usuarioOpt.get().getId(), nombre.trim(), telefono.trim(), direccion.trim());
        session.setAttribute("nombreUsuario", actualizado.getNombre());
        redirectAttributes.addFlashAttribute("mensajeExito", "Tus datos de repartidor fueron actualizados.");
        return "redirect:/delivery/perfil";
    }

    private Optional<Usuario> obtenerDeliverySesion(HttpSession session) {
        Object usuarioId = session.getAttribute("usuarioId");
        Optional<Usuario> usuarioOpt = Optional.empty();
        if (usuarioId instanceof Integer id) {
            usuarioOpt = usuarioService.buscarPorId(id);
        }

        if (usuarioOpt.isEmpty()) {
            Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
            if (authentication != null && authentication.isAuthenticated()
                    && !"anonymousUser".equals(authentication.getName())) {
                usuarioOpt = usuarioService.buscarPorEmail(authentication.getName());
            }
        }

        return usuarioOpt.filter(u -> "DELIVERY".equals(u.getRol()) || "ADMIN".equals(u.getRol()));
    }
}
