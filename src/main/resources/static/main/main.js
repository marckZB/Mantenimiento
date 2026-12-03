/**
 * MEDINA FRAGRANCES - CONSOLIDATED JAVASCRIPT
 */

// =========================================
// ESTADO GLOBAL
// =========================================
let cart = JSON.parse(localStorage.getItem('medinaCart')) || [];
let users = JSON.parse(localStorage.getItem('medinaUsers')) || [];
let currentUser = JSON.parse(localStorage.getItem('medinaCurrentUser')) || null;

// =========================================
// MÓDULO: CARRITO
// =========================================
const CartModule = {
  init() {
    this.updateCounter();
    this.renderOffcanvas();
    this.bindAddToCartButtons();
    this.syncStockFromServer();
  },

  resolveStockKey(item) {
    if (!item) return '';
    if (item.stockGroup) return String(item.stockGroup);
    const idStr = String(item.id || '');
    if (idStr.startsWith('decant-')) {
      return idStr.replace(/-\d+$/, '');
    }
    return idStr;
  },

  getMaxStock(item) {
    if (!item || item.stock === undefined || item.stock === null || item.stock === '') {
      return null;
    }
    const parsed = parseInt(item.stock, 10);
    return Number.isNaN(parsed) ? null : parsed;
  },

  getGroupQty(stockKey) {
    return cart.reduce((sum, item) => {
      return this.resolveStockKey(item) === stockKey ? sum + Number(item.quantity || 0) : sum;
    }, 0);
  },

  async syncStockFromServer() {
    if (!cart.length) return;
    try {
      const response = await fetch('/api/productos/stock', { cache: 'no-store' });
      if (!response.ok) return;
      const stockMap = await response.json();
      let changed = false;

      const updatedCart = [];
      for (const item of cart) {
        const key = this.resolveStockKey(item);
        if (Object.prototype.hasOwnProperty.call(stockMap, key)) {
          const liveStock = parseInt(stockMap[key], 10);
          if (!Number.isNaN(liveStock)) {
            if (item.stock !== liveStock) {
              item.stock = liveStock;
              changed = true;
            }
            if (liveStock <= 0) {
              changed = true;
              continue;
            }
            const usedInGroup = updatedCart.reduce((sum, prev) => {
              return this.resolveStockKey(prev) === key ? sum + Number(prev.quantity || 0) : sum;
            }, 0);
            const remaining = Math.max(0, liveStock - usedInGroup);
            if (remaining <= 0) {
              changed = true;
              continue;
            }
            if (item.quantity > remaining) {
              item.quantity = remaining;
              changed = true;
            }
          }
        }
        updatedCart.push(item);
      }

      if (changed) {
        cart = updatedCart;
        this.save();
      } else {
        this.renderOffcanvas();
        if (typeof window.renderFullCart === 'function') {
          window.renderFullCart();
        }
      }
    } catch (_) {
      // Silencioso si no hay conexion al endpoint de stock
    }
  },

  updateCounter() {
    const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
    document.querySelectorAll('.cart-counter').forEach(counter => {
      counter.textContent = cartCount;
      counter.style.display = cartCount > 0 ? 'inline-block' : 'none';
    });
    const countText = document.querySelector('.cart-count-text');
    if (countText) countText.textContent = cartCount;
  },

  save() {
    localStorage.setItem('medinaCart', JSON.stringify(cart));
    this.updateCounter();
    this.renderOffcanvas();
    if (typeof window.renderFullCart === 'function') {
      window.renderFullCart();
    }
  },

  add(product) {
    const productId = String(product.id);
    const stockKey = this.resolveStockKey(product);
    const maxStock = this.getMaxStock(product);
    const currentGroupQty = this.getGroupQty(stockKey);

    if (maxStock !== null && maxStock <= 0) {
      showNotification('Este producto está agotado', 'warning');
      return false;
    }

    if (maxStock !== null && currentGroupQty + 1 > maxStock) {
      showNotification(`Solo hay ${maxStock} unidad(es) disponibles en stock`, 'warning');
      return false;
    }

    const existing = cart.find(item => String(item.id) === productId);
    if (existing) {
      existing.quantity += 1;
      if (maxStock !== null) existing.stock = maxStock;
      if (product.stockGroup) existing.stockGroup = product.stockGroup;
    } else {
      cart.push({
        ...product,
        id: productId,
        stock: maxStock,
        stockGroup: product.stockGroup || stockKey,
        quantity: 1
      });
    }
    this.save();
    showNotification('Producto añadido al carrito', 'success');
    const offcanvasEl = document.getElementById('cartOffcanvas');
    if (offcanvasEl && window.bootstrap && bootstrap.Offcanvas) {
      const offcanvas = bootstrap.Offcanvas.getOrCreateInstance
        ? bootstrap.Offcanvas.getOrCreateInstance(offcanvasEl)
        : new bootstrap.Offcanvas(offcanvasEl);
      offcanvas.show();
    }
    return true;
  },

  remove(id) {
    const targetId = String(id);
    cart = cart.filter(item => String(item.id) !== targetId);
    this.save();
    showNotification('Producto eliminado', 'warning');
  },

  updateQty(id, change) {
    const item = cart.find(i => String(i.id) === String(id));
    if (!item) return;

    if (change > 0) {
      const maxStock = this.getMaxStock(item);
      const groupQty = this.getGroupQty(this.resolveStockKey(item));
      if (maxStock !== null && groupQty + change > maxStock) {
        showNotification(`Stock máximo disponible: ${maxStock} unidad(es)`, 'warning');
        return;
      }
    }

    item.quantity += change;
    if (item.quantity <= 0) this.remove(id);
    else this.save();
  },

  calcTotal() {
    return cart.reduce((total, item) => total + (item.price * item.quantity), 0);
  },

  renderOffcanvas() {
    const container = document.getElementById('offcanvas-cart-items');
    const summary = document.getElementById('offcanvas-cart-summary');
    if (!container) return;

    const totalItems = cart.reduce((acc, item) => acc + item.quantity, 0);
    const countText = document.querySelector('.cart-count-text');
    if (countText) countText.textContent = totalItems;

    if (cart.length === 0) {
      container.innerHTML = `
        <div class="text-center py-5 text-muted">
          <i class="bi bi-bag-x display-4 d-block mb-3"></i>
          <p class="mb-2">Tu carrito está vacío</p>
          <a href="/catalogo" class="btn btn-sm btn-outline-dark mt-2">
            <i class="bi bi-grid me-1"></i>IR AL CATÁLOGO
          </a>
        </div>`;
      if (summary) summary.style.display = 'none';
      return;
    }

    let html = '';
    cart.forEach(item => {
      const maxStock = this.getMaxStock(item);
      const groupQty = this.getGroupQty(this.resolveStockKey(item));
      const reachedMax = maxStock !== null && groupQty >= maxStock;
      const stockHint = maxStock !== null
        ? `<small class="text-muted d-block mb-1" style="font-size: 0.72rem;">Stock disponible: ${maxStock}</small>`
        : '';

      html += `
        <div class="d-flex align-items-center mb-3 pb-3 border-bottom">
          <img src="${item.image}" class="rounded" style="width: 70px; height: 70px; object-fit: cover; background: #f8f9fa; padding: 5px;" alt="${item.name}">
          <div class="ms-3 flex-grow-1">
            <h6 class="mb-0 fw-bold" style="font-size: 0.9rem;">${item.name}</h6>
            <p class="text-muted small mb-1">${item.description || ''}</p>
            ${stockHint}
            <div class="d-flex align-items-center gap-2">
              <button class="btn btn-sm btn-outline-secondary py-0 px-2" onclick="updateQuantity('${item.id}', -1)" style="font-size: 0.8rem;">-</button>
              <span class="fw-bold small">${item.quantity}</span>
              <button class="btn btn-sm btn-outline-secondary py-0 px-2" onclick="updateQuantity('${item.id}', 1)" style="font-size: 0.8rem;" ${reachedMax ? 'disabled title="Stock máximo alcanzado"' : ''}>+</button>
            </div>
          </div>
          <div class="text-end ms-2">
            <p class="fw-bold mb-1" style="font-size: 0.9rem;">S/. ${(item.price * item.quantity).toFixed(2)}</p>
            <button class="btn btn-link text-danger p-0 text-decoration-none" onclick="removeFromCart('${item.id}')" style="font-size: 0.75rem;">
              <i class="bi bi-trash3"></i> Quitar
            </button>
          </div>
        </div>`;
    });

    container.innerHTML = html;
    if (summary) summary.style.display = 'block';

    const subtotal = this.calcTotal();
    const shipping = subtotal >= 350 ? 0 : 20;
    const total = subtotal + shipping;

    const subtotalEl = document.getElementById('offcanvas-subtotal');
    const shippingEl = document.getElementById('offcanvas-shipping');
    const shippingMsg = document.getElementById('offcanvas-shipping-msg');
    const totalEl = document.getElementById('offcanvas-total');

    if (subtotalEl) subtotalEl.textContent = `S/. ${subtotal.toFixed(2)}`;
    if (shippingEl) {
      if (shipping === 0) {
        shippingEl.textContent = 'GRATIS';
        shippingEl.className = 'text-success fw-bold';
      } else {
        shippingEl.textContent = `S/. ${shipping.toFixed(2)}`;
        shippingEl.className = 'fw-bold';
      }
    }
    if (shippingMsg) {
      shippingMsg.textContent = shipping > 0 ? `¡Faltan S/. ${(350 - subtotal).toFixed(2)} para envío gratis!` : '¡Envío gratis aplicado!';
    }
    if (totalEl) totalEl.textContent = `S/. ${total.toFixed(2)}`;
  },

  checkout() {
    if (cart.length === 0) {
      showNotification('Tu carrito está vacío', 'warning');
      return;
    }
    window.location.href = '/checkout';
  },

  bindAddToCartButtons() {
    
    document.querySelectorAll('.btn-add-to-cart').forEach(btn => {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        const card = this.closest('.product-card, .decant-card');
        if (!card) return;
        const product = {
          id: card.dataset.id,
          name: card.dataset.name,
          price: parseFloat(card.dataset.price),
          image: card.dataset.image,
          description: card.dataset.description,
          stock: card.dataset.stock !== undefined ? parseInt(card.dataset.stock, 10) : undefined
        };
        CartModule.add(product);
      });
    });
  }
};

// =========================================
// UTILIDADES
// =========================================
function showNotification(message, type = 'success') {
  const bg = type === 'success' ? 'bg-dark' : type === 'warning' ? 'bg-warning text-dark' : 'bg-info';
  const icon = type === 'success' ? 'check-circle' : type === 'warning' ? 'exclamation-triangle' : 'info-circle';
  const note = document.createElement('div');
  note.className = `alert ${bg} text-white position-fixed top-0 end-0 m-3 z-3 shadow-lg`;
  note.style.cssText = 'z-index: 9999; animation: slideInRight 0.3s ease; min-width: 250px;';
  note.innerHTML = `<div class="d-flex align-items-center"><i class="bi bi-${icon} me-2"></i><span>${message}</span></div>`;
  document.body.appendChild(note);
  setTimeout(() => {
    note.style.animation = 'slideOutRight 0.3s ease';
    setTimeout(() => note.remove(), 300);
  }, 2000);
}

// =========================================
// MODAL DE PRODUCTO - CATALOGO
// =========================================
let currentCatalogProduct = null;

function productFromCard(card) {
  if (!card) return null;
  return {
    id: card.dataset.id,
    name: card.dataset.name,
    brand: card.dataset.brand || '',
    price: parseFloat(card.dataset.price || '0'),
    image: card.dataset.image,
    description: card.dataset.description || '',
    category: card.dataset.category || '',
    stock: parseInt(card.dataset.stock || '0', 10),
    notes: card.dataset.notes || 'Salida fresca, corazon especiado y fondo amaderado elegante.'
  };
}

function openProductModal(product) {
  const modal = document.getElementById('productModal');
  if (!modal || !product) return;
  currentCatalogProduct = product;

  const img = document.getElementById('productModalImg');
  const title = document.getElementById('productModalTitle');
  const brand = document.getElementById('productModalBrand');
  const desc = document.getElementById('productModalDesc');
  const notes = document.getElementById('productModalNotes');
  const price = document.getElementById('productModalPrice');
  const addBtn = document.getElementById('productModalAdd');

  if (img) {
    img.src = product.image;
    img.alt = product.name;
  }
  if (title) title.textContent = product.name;
  if (brand) brand.textContent = product.brand || product.category || 'MEDINA FRAGRANCES';
  if (desc) desc.textContent = product.description;
  if (notes) notes.textContent = product.notes;
  if (price) price.textContent = `S/. ${product.price.toFixed(2)}`;
  if (addBtn) addBtn.disabled = product.stock === 0;

  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open-soft');
}

function closeProductModal() {
  const modal = document.getElementById('productModal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open-soft');
}

function addCatalogProductFromModal() {
  if (!currentCatalogProduct) return;
  const productToAdd = {
    id: currentCatalogProduct.id,
    name: currentCatalogProduct.name,
    price: currentCatalogProduct.price,
    image: currentCatalogProduct.image,
    description: currentCatalogProduct.description,
    stock: currentCatalogProduct.stock
  };
  closeProductModal();
  CartModule.add(productToAdd);
}

function bindCatalogModal() {
  document.querySelectorAll('.catalog-product-card').forEach(card => {
    card.addEventListener('click', (event) => {
      if (event.target.closest('.btn-add-to-cart')) return;
      openProductModal(productFromCard(card));
    });
  });

  document.querySelectorAll('.btn-view-product').forEach(btn => {
    btn.addEventListener('click', (event) => {
      const card = btn.closest('.product-card, .decant-card');
      if (!card || !card.classList.contains('catalog-product-card')) return;
      event.preventDefault();
      event.stopPropagation();
      openProductModal(productFromCard(card));
    });
  });

  document.querySelectorAll('[data-close-product-modal]').forEach(el => {
    el.addEventListener('click', closeProductModal);
  });

  const addBtn = document.getElementById('productModalAdd');
  if (addBtn) addBtn.addEventListener('click', addCatalogProductFromModal);
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeProductModal();
});

function showLoginModal() {
  alert('Función de login - Conecta con tu backend');
}

if (!document.getElementById('anim-styles')) {
  const style = document.createElement('style');
  style.id = 'anim-styles';
  style.textContent = `
    @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
    @keyframes slideOutRight { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }
  `;
  document.head.appendChild(style);
}

// =========================================
// LÓGICA DEL MODAL DE DECANTS
// =========================================
let currentDecantProduct = {};
let selectedSize = 5; // Por defecto 5ml
const sizeMultipliers = { 3: 0.65, 5: 1.0, 10: 1.9 }; // Factores de precio

function openDecantModal(id, title, basePrice, image, desc, brand, stock) {
  const parsedStock = stock !== undefined && stock !== null && stock !== '' ? parseInt(stock, 10) : null;
  let imgSrc = image || '';
  if (imgSrc && !imgSrc.startsWith('/') && !imgSrc.startsWith('http')) {
    imgSrc = '/' + imgSrc;
  }
  currentDecantProduct = { id, title, basePrice, image: imgSrc, desc, brand, stock: parsedStock };
  selectedSize = 5; // Resetear a 5ml al abrir

  // Actualizar contenido del modal
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBrand').textContent = brand || title.split(' ')[0];
  document.getElementById('modalImg').src = imgSrc;
  document.getElementById('modalDesc').textContent = desc || '';

  const stockEl = document.getElementById('modalStock');
  const addBtn = document.getElementById('decantModalAddBtn');
  const buyBtn = document.getElementById('decantModalBuyBtn');
  if (stockEl && parsedStock !== null && !Number.isNaN(parsedStock)) {
    stockEl.textContent = parsedStock > 0 ? `Stock disponible: ${parsedStock} unidad(es)` : 'Sin stock disponible';
    stockEl.className = parsedStock > 0 ? 'small fw-semibold text-success mb-0' : 'small fw-semibold text-danger mb-0';
  }
  if (addBtn) addBtn.disabled = parsedStock !== null && parsedStock <= 0;
  if (buyBtn) buyBtn.disabled = parsedStock !== null && parsedStock <= 0;

  // Resetear botones de tamaño visualmente
  document.querySelectorAll('.size-option').forEach(btn => btn.classList.remove('active'));
  const defaultOpt = document.querySelector('.size-option:nth-child(2)');
  if (defaultOpt) defaultOpt.classList.add('active');

  updateModalPrice();

  // Mostrar Modal
  const modalEl = document.getElementById('decantModal');
  if (modalEl && window.bootstrap && bootstrap.Modal) {
    const modal = bootstrap.Modal.getOrCreateInstance ? bootstrap.Modal.getOrCreateInstance(modalEl) : new bootstrap.Modal(modalEl);
    modal.show();
  }
}

function selectDecantSize(size) {
  selectedSize = size;
  
  // Actualizar estilo visual de botones
  document.querySelectorAll('.size-option').forEach(btn => {
    btn.classList.remove('active');
    if(btn.textContent.trim() === size + 'ml') {
      btn.classList.add('active');
    }
  });

  updateModalPrice();
}

function updateModalPrice() {
  const finalPrice = (currentDecantProduct.basePrice * sizeMultipliers[selectedSize]).toFixed(2);
  document.getElementById('modalPrice').textContent = `S/. ${finalPrice}`;
}

function addToCartFromModal() {
  if (!currentDecantProduct || !currentDecantProduct.id) return false;
  const finalPrice = currentDecantProduct.basePrice * sizeMultipliers[selectedSize];
  const productName = `${currentDecantProduct.title} (${selectedSize}ml)`;

  const item = {
    id: `${currentDecantProduct.id}-${selectedSize}`,
    stockGroup: String(currentDecantProduct.id),
    stock: currentDecantProduct.stock,
    name: productName,
    price: finalPrice,
    image: currentDecantProduct.image,
    description: `Decant de ${selectedSize}ml`
  };

  const modalEl = document.getElementById('decantModal');
  if (modalEl && window.bootstrap && bootstrap.Modal) {
    const modal = bootstrap.Modal.getOrCreateInstance
      ? bootstrap.Modal.getOrCreateInstance(modalEl)
      : bootstrap.Modal.getInstance(modalEl);
    if (modal) modal.hide();
  }

  return CartModule.add(item);
}

function buyNowFromModal() {
  if (addToCartFromModal()) {
    setTimeout(() => CartModule.checkout(), 500);
  }
}

function bindDecantCardModal() {
  document.querySelectorAll('.decant-card').forEach(card => {
    card.addEventListener('click', (event) => {
      if (event.target.closest('button:not(.btn-dynamic-decant), a')) return;
      openDecantModal(
        card.dataset.id,
        card.dataset.name,
        parseFloat(card.dataset.price || '0'),
        card.dataset.image,
        card.dataset.description || '',
        card.dataset.brand || '',
        card.dataset.stock
      );
    });
  });
}

// =========================================
// INICIALIZACIÓN
// =========================================
document.addEventListener('DOMContentLoaded', () => {
  CartModule.init();
  bindCatalogModal();
  bindDecantCardModal();
});

// =========================================
// EXPORTS GLOBALES
// =========================================
window.addToCart = (p) => CartModule.add(p);
window.removeFromCart = (id) => CartModule.remove(id);
window.updateQuantity = (id, ch) => CartModule.updateQty(id, ch);
window.proceedToCheckout = () => CartModule.checkout();
window.showLoginModal = showLoginModal;
window.openProductModal = openProductModal;
window.closeProductModal = closeProductModal;

// Funciones globales para el modal de decants
window.openDecantModal = openDecantModal;
window.selectDecantSize = selectDecantSize;
window.addToCartFromModal = addToCartFromModal;
window.buyNowFromModal = buyNowFromModal;


// =========================================
// Login & Registo
// =========================================
document.addEventListener('DOMContentLoaded', () => {
    
    // 1. GESTIÓN DEL NAVBAR
    const nombreGuardado = localStorage.getItem('usuarioNombre');
    const iconoUsuario = document.querySelector('.bi-person');

    if (nombreGuardado && iconoUsuario) {
        const contenedor = iconoUsuario.parentElement;
        contenedor.innerHTML = `
            <div class="d-flex align-items-center">
                <span class="me-2 small fw-bold text-dark text-uppercase">HOLA, ${nombreGuardado}</span>
                <a href="#" id="btnLogout" class="text-danger small text-decoration-none ms-2">SALIR</a>
            </div>
        `;
        document.getElementById('btnLogout').addEventListener('click', (e) => {
            e.preventDefault();
            localStorage.removeItem('usuarioNombre');
            window.location.href = '/';
        });
    }

    // 2. REGISTRO
    const formReg = document.getElementById('formRegister');
    if (formReg) {
        formReg.addEventListener('submit', (e) => {
            e.preventDefault();
            
            const nombre = document.getElementById('regNombre').value;
            const email = document.getElementById('regEmail').value;
            const pass = document.getElementById('regPass').value;

            let usuarios = JSON.parse(localStorage.getItem('usuarios_registrados')) || [];
            
            usuarios.push({ nombre: nombre, email: email, pass: pass });
            localStorage.setItem('usuarios_registrados', JSON.stringify(usuarios));

            alert("Registro exitoso. Ahora puedes iniciar sesión.");
            window.location.href = '/login';
        });
    }

    // 3. LOGIN
    const formLog = document.getElementById('formLogin');
    if (formLog) {
        formLog.addEventListener('submit', (e) => {
            e.preventDefault();
            
            const emailIngresado = document.getElementById('loginEmail').value;
            const passIngresada = document.getElementById('loginPass').value;

            let usuarios = JSON.parse(localStorage.getItem('usuarios_registrados')) || [];

            const usuarioEncontrado = usuarios.find(u => u.email === emailIngresado && u.pass === passIngresada);

            if (usuarioEncontrado) {
                const primerNombre = usuarioEncontrado.nombre.trim().split(' ')[0];
                localStorage.setItem('usuarioNombre', primerNombre.toUpperCase());
                window.location.href = '/';
            } else {
                alert("Correo o contraseña incorrectos. ¿Ya te registraste?");
            }
        });
    }
});
