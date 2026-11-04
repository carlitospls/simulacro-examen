// Constantes de cálculo para el carrito
const TIPO_IVA = 0.21;
const GASTOS_ENVIO_BASE = 4.99;
const UMBRAL_ENVIO_GRATIS = 50;
const CANTIDAD_MAXIMA = 10;

// Función de redondeo a 2 decimales para evitar imprecisiones de coma flotante
const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Exportamos el cálculo del precio unitario teniendo en cuenta posibles descuentos
export const calcularPrecioUnitario = (producto) => {
    if (!producto) return 0;
    const precio = Number(producto.precio) || 0;
    if (producto.descuento?.tieneDescuento) {
        const porcentaje = Number(producto.descuento.porcentaje) || 0;
        return redondear(precio - (precio * porcentaje / 100));
    }
    return redondear(precio);
};

// En el estado inicial, iva almacena el importe acumulado del IVA (0), no el tipo impositivo
const initialStateCarrito = {
    carrito: {
        itemsCarrito: [], //<--- array de objetos: { producto:{ nombre, id, precio, imagen, descuento}, cantidad: }
        subtotal: 0,
        gastosEnvio: 0,
        iva: 0,
        total: 0
    }
};

export const CarritoSlice = (set, get, store) => {
    return {
        ...initialStateCarrito,
        setCarrito: (accion, newItem) => {
            set(stateAnterior => {
                const itemsAnteriores = stateAnterior.carrito.itemsCarrito;
                let _itemsActualizados = itemsAnteriores;

                // Modificación inmutable del array de items sin mutar objetos existentes
                switch (accion) {
                    case 'agregar': {
                        const existe = itemsAnteriores.some(item => item.producto._id === newItem.producto._id);
                        if (existe) {
                            _itemsActualizados = itemsAnteriores.map(item => {
                                if (item.producto._id === newItem.producto._id) {
                                    return {
                                        ...item,
                                        cantidad: Math.min(CANTIDAD_MAXIMA, item.cantidad + newItem.cantidad)
                                    };
                                }
                                return item;
                            });
                        } else {
                            _itemsActualizados = [...itemsAnteriores, { ...newItem }];
                        }
                        break;
                    }
                    case 'modificar': {
                        _itemsActualizados = itemsAnteriores.map(item => {
                            if (item.producto._id === newItem.producto._id) {
                                return {
                                    ...item,
                                    cantidad: newItem.cantidad
                                };
                            }
                            return item;
                        });
                        break;
                    }
                    case 'eliminar': {
                        _itemsActualizados = itemsAnteriores.filter(item => item.producto._id !== newItem.producto._id);
                        break;
                    }
                }

                // Si no quedan items en el carrito, todos los importes se restablecen a 0
                if (_itemsActualizados.length === 0) {
                    return {
                        ...stateAnterior,
                        carrito: {
                            itemsCarrito: [],
                            subtotal: 0,
                            gastosEnvio: 0,
                            iva: 0,
                            total: 0
                        }
                    };
                }

                // Recalculamos subtotal, gastos de envío, IVA y total de forma redondeada
                const _subtotal = redondear(
                    _itemsActualizados.reduce((acc, item) => {
                        const precioUnitario = calcularPrecioUnitario(item.producto);
                        return acc + (precioUnitario * item.cantidad);
                    }, 0)
                );

                const _gastosEnvio = _subtotal < UMBRAL_ENVIO_GRATIS ? GASTOS_ENVIO_BASE : 0;
                const _iva = redondear(_subtotal * TIPO_IVA);
                const _total = redondear(_subtotal + _gastosEnvio + _iva);

                return {
                    ...stateAnterior,
                    carrito: {
                        itemsCarrito: _itemsActualizados,
                        subtotal: _subtotal,
                        gastosEnvio: _gastosEnvio,
                        iva: _iva,
                        total: _total
                    }
                };
            });
        },
        resetCarrito: () => set(stateAnterior => ({ ...stateAnterior, ...initialStateCarrito }))
    }; //<--- objeto a incrustar en el state global
};
