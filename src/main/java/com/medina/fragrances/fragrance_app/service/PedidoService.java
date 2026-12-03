package com.medina.fragrances.fragrance_app.service;

import com.medina.fragrances.fragrance_app.model.Decant;
import com.medina.fragrances.fragrance_app.model.Pedido;
import com.medina.fragrances.fragrance_app.model.Producto;
import com.medina.fragrances.fragrance_app.model.Usuario;
import com.medina.fragrances.fragrance_app.repository.DecantRepository;
import com.medina.fragrances.fragrance_app.repository.PedidoRepository;
import com.medina.fragrances.fragrance_app.repository.ProductoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class PedidoService {

    private final PedidoRepository pedidoRepository;
    private final ProductoRepository productoRepository;
    private final DecantRepository decantRepository;

    public PedidoService(PedidoRepository pedidoRepository,
                         ProductoRepository productoRepository,
                         DecantRepository decantRepository) {
        this.pedidoRepository = pedidoRepository;
        this.productoRepository = productoRepository;
        this.decantRepository = decantRepository;
    }

    @Transactional
    public Pedido guardar(Pedido pedido) {
        return pedidoRepository.save(pedido);
    }

    @Transactional(readOnly = true)
    public List<Pedido> listarPorUsuario(Usuario usuario) {
        return pedidoRepository.findByUsuario(usuario);
    }

    @Transactional(readOnly = true)
    public List<Pedido> listarTodos() {
        return pedidoRepository.findAll();
    }

    @Transactional(readOnly = true)
    public Optional<Pedido> buscarPorId(Integer id) {
        return pedidoRepository.findById(id);
    }

    @Transactional(readOnly = true)
    public List<Pedido> listarPorEstado(String estado) {
        return pedidoRepository.findByEstado(estado);
    }

    @Transactional(readOnly = true)
    public Map<Integer, Long> contarPedidosPorUsuario() {
        return pedidoRepository.findAll().stream()
                .filter(pedido -> pedido.getUsuario() != null && pedido.getUsuario().getId() != null)
                .collect(Collectors.groupingBy(pedido -> pedido.getUsuario().getId(), Collectors.counting()));
    }

    @Transactional
    public void actualizarEstado(Integer id, String estado) {
        pedidoRepository.findById(id).ifPresent(pedido -> {
            String estadoActual = pedido.getEstado();
            if ("CANCELADO".equals(estadoActual) || "ENTREGADO".equals(estadoActual)) {
                return;
            }
            if ("CANCELADO".equals(estado)) {
                devolverStock(pedido);
            }
            pedido.setEstado(estado);
            pedidoRepository.save(pedido);
        });
    }

    private void devolverStock(Pedido pedido) {
        int cantidad = pedido.getCantidad() != null ? pedido.getCantidad() : 0;
        if (cantidad <= 0) {
            return;
        }

        if (pedido.getDecantId() != null) {
            decantRepository.findById(pedido.getDecantId()).ifPresent(decant -> {
                int stockActual = decant.getStock() != null ? decant.getStock() : 0;
                decant.setStock(stockActual + cantidad);
                decantRepository.save(decant);
            });
            return;
        }

        Producto producto = pedido.getProducto();
        if (producto == null) {
            return;
        }

        if ("Decant".equalsIgnoreCase(producto.getCategoria()) && producto.getNombre() != null) {
            String nombreBase = producto.getNombre().replaceAll("\\s*\\(\\d+ml\\)$", "").trim();
            Optional<Decant> decantMatch = decantRepository.findAll().stream()
                    .filter(d -> d.getNombre() != null && d.getNombre().equalsIgnoreCase(nombreBase))
                    .findFirst();
            if (decantMatch.isPresent()) {
                Decant decant = decantMatch.get();
                int stockActual = decant.getStock() != null ? decant.getStock() : 0;
                decant.setStock(stockActual + cantidad);
                decantRepository.save(decant);
                return;
            }
        }

        int stockActual = producto.getStock() != null ? producto.getStock() : 0;
        producto.setStock(stockActual + cantidad);
        productoRepository.save(producto);
    }

    /**
     * Historial de pedidos del cliente ordenado del mas reciente al mas antiguo.
     * Usado en /usuario/pedidos y en el dashboard del cliente.
     */
    @Transactional(readOnly = true)
    public List<Pedido> listarPorUsuarioOrdenado(Usuario usuario) {
        return pedidoRepository.findByUsuarioOrderByFechaDesc(usuario);
    }

    /**
     * Devuelve un pedido SOLO si pertenece al usuario indicado.
     * Evita que un cliente vea pedidos ajenos manipulando la URL
     * /usuario/pedidos/{id}.
     */
    @Transactional(readOnly = true)
    public Optional<Pedido> buscarPedidoDeUsuario(Integer pedidoId, Usuario usuario) {
        if (pedidoId == null || usuario == null) {
            return Optional.empty();
        }
        return pedidoRepository.findById(pedidoId)
                .filter(pedido -> pedido.getUsuario() != null
                        && pedido.getUsuario().getId() != null
                        && pedido.getUsuario().getId().equals(usuario.getId()));
    }

    /**
     * Indica si el pedido representa una venta efectivamente pagada.
     * Excluye PENDIENTE, CANCELADO y los pedidos ENVIADO con pago contra entrega
     * (que se consideran pagados recien al marcarse ENTREGADO).
     */
    public static boolean esVentaPagada(Pedido pedido) {
        if (pedido == null || pedido.getEstado() == null) {
            return false;
        }
        String estado = pedido.getEstado();
        if ("PAGADO".equals(estado) || "ENTREGADO".equals(estado)) {
            return true;
        }
        if ("ENVIADO".equals(estado)) {
            String metodoPago = pedido.getMetodoPago();
            return metodoPago == null || !metodoPago.toLowerCase().contains("contra");
        }
        return false;
    }

}
