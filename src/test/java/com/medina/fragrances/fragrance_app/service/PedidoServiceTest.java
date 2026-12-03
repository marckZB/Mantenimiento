package com.medina.fragrances.fragrance_app.service;

import com.medina.fragrances.fragrance_app.model.Decant;
import com.medina.fragrances.fragrance_app.model.Pedido;
import com.medina.fragrances.fragrance_app.model.Producto;
import com.medina.fragrances.fragrance_app.repository.DecantRepository;
import com.medina.fragrances.fragrance_app.repository.PedidoRepository;
import com.medina.fragrances.fragrance_app.repository.ProductoRepository;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PedidoServiceTest {

    @Test
    void esVentaPagadaExcluyePendientesCanceladosYContraEntregaEnRuta() {
        assertTrue(PedidoService.esVentaPagada(pedido("PAGADO", "Yape / Plin")));
        assertTrue(PedidoService.esVentaPagada(pedido("ENTREGADO", "Pago contra entrega")));
        assertTrue(PedidoService.esVentaPagada(pedido("ENVIADO", "Yape / Plin")));

        assertFalse(PedidoService.esVentaPagada(pedido("PENDIENTE", "Pago contra entrega")));
        assertFalse(PedidoService.esVentaPagada(pedido("CANCELADO", "Yape / Plin")));
        assertFalse(PedidoService.esVentaPagada(pedido("ENVIADO", "Pago contra entrega")));
        assertFalse(PedidoService.esVentaPagada(null));
    }

    @Test
    void cancelarPedidoDevuelveStockAlProductoYSoloUnaVez() {
        PedidoRepository pedidoRepo = Mockito.mock(PedidoRepository.class);
        ProductoRepository productoRepo = Mockito.mock(ProductoRepository.class);
        DecantRepository decantRepo = Mockito.mock(DecantRepository.class);
        PedidoService service = new PedidoService(pedidoRepo, productoRepo, decantRepo);

        Producto producto = new Producto();
        producto.setId(10);
        producto.setNombre("Afnan 9 PM");
        producto.setCategoria("Para Él");
        producto.setStock(4);

        Pedido pedido = new Pedido();
        pedido.setId(1);
        pedido.setProducto(producto);
        pedido.setCantidad(3);
        pedido.setEstado("PENDIENTE");

        when(pedidoRepo.findById(1)).thenReturn(Optional.of(pedido));

        service.actualizarEstado(1, "CANCELADO");
        assertEquals("CANCELADO", pedido.getEstado());
        assertEquals(7, producto.getStock());
        verify(productoRepo, times(1)).save(producto);

        // Un segundo intento sobre un pedido ya cancelado no debe volver a sumar stock
        service.actualizarEstado(1, "CANCELADO");
        assertEquals(7, producto.getStock());
        verify(productoRepo, times(1)).save(producto);
    }

    @Test
    void cancelarPedidoDecantDevuelveStockAlDecant() {
        PedidoRepository pedidoRepo = Mockito.mock(PedidoRepository.class);
        ProductoRepository productoRepo = Mockito.mock(ProductoRepository.class);
        DecantRepository decantRepo = Mockito.mock(DecantRepository.class);
        PedidoService service = new PedidoService(pedidoRepo, productoRepo, decantRepo);

        Decant decant = new Decant();
        decant.setId(5);
        decant.setNombre("Valentino Uomo Intense");
        decant.setStock(8);

        Producto placeholder = new Producto();
        placeholder.setNombre("Valentino Uomo Intense (5ml)");
        placeholder.setCategoria("Decant");
        placeholder.setStock(0);

        Pedido pedido = new Pedido();
        pedido.setId(2);
        pedido.setProducto(placeholder);
        pedido.setDecantId(5);
        pedido.setCantidad(2);
        pedido.setEstado("PAGADO");

        when(pedidoRepo.findById(2)).thenReturn(Optional.of(pedido));
        when(decantRepo.findById(5)).thenReturn(Optional.of(decant));

        service.actualizarEstado(2, "CANCELADO");
        assertEquals("CANCELADO", pedido.getEstado());
        assertEquals(10, decant.getStock());
        verify(decantRepo, times(1)).save(decant);
    }

    private Pedido pedido(String estado, String metodoPago) {
        Pedido p = new Pedido();
        p.setEstado(estado);
        p.setMetodoPago(metodoPago);
        return p;
    }
}
