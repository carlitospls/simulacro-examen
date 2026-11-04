import { useState } from 'react';
import { useNavigate } from 'react-router';
import useStore from '../../../stateGlobal/zustandStateSlices.js';
import { calcularPrecioUnitario } from '../../../stateGlobal/zustandSlices/CarritoSlice.js';

function MostrarCarrito() {
    const navigate = useNavigate();
    const { carrito, setCarrito, sesionIniciada, accessToken, resetCarrito } = useStore();
    const items = carrito?.itemsCarrito || [];

    const [enviando, setEnviando] = useState(false);
    const [mensajeError, setMensajeError] = useState('');
    const [mensajeExito, setMensajeExito] = useState('');

    async function handlerFinalizarPedido() {
        // Si no hay sesión iniciada, redirigimos a login/registro
        if (!sesionIniciada) {
            navigate('/Cliente/LoginRegistro');
            return;
        }

        setMensajeError('');
        setMensajeExito('');
        setEnviando(true);

        try {
            // Mapeamos los items sin enviar precios al servidor
            const bodyData = {
                items: items.map(i => ({
                    idProducto: i.producto._id,
                    cantidad: i.cantidad
                }))
            };

            const res = await fetch('http://localhost:3000/api/Cliente/FinalizarPedido', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify(bodyData)
            });

            const respServer = await res.json();

            if (respServer.codigo === 0) {
                // Vaciamos el carrito y mostramos el ID del pedido
                resetCarrito();
                setMensajeExito(`Pedido creado correctamente. ID del pedido: ${respServer.datos?.pedido?._id}`);
            } else {
                setMensajeError(respServer.mensaje || 'Error al finalizar el pedido');
            }
        } catch (error) {
            console.error('Error al realizar el pedido:', error);
            setMensajeError(error.message || 'Error de conexión con el servidor');
        } finally {
            setEnviando(false);
        }
    }

    return (
        <div className="container py-4">
            {/* Los alerts se renderizan fuera de la rama vacía para persistir tras resetCarrito() */}
            {mensajeError && (
                <div className="alert alert-danger" role="alert">
                    {mensajeError}
                </div>
            )}
            {mensajeExito && (
                <div className="alert alert-success" role="alert">
                    {mensajeExito}
                </div>
            )}

            {items.length === 0 ? (
                <div className="py-4">
                    <div className="alert alert-warning" role="alert">
                        Tu cesta esta vacia
                    </div>
                    <button 
                        type="button" 
                        className="btn btn-primary" 
                        onClick={() => navigate('/')}
                    >
                        Volver a la tienda
                    </button>
                </div>
            ) : (
                <>
                    <h2 className="mb-4">Mi Cesta</h2>
                    <div className="row g-4">
                        {/* Lista de productos en el carrito */}
                        <div className="col-12 col-lg-8">
                            <div className="card shadow-sm">
                                <div className="card-body p-0">
                                    <ul className="list-group list-group-flush">
                                        {items.map((item) => {
                                            const precioUnit = calcularPrecioUnitario(item.producto);
                                            return (
                                                <li 
                                                    key={item.producto._id} 
                                                    className="list-group-item p-3 d-flex flex-column flex-sm-row align-items-center justify-content-between gap-3"
                                                >
                                                    {/* Imagen y nombre del producto */}
                                                    <div className="d-flex align-items-center gap-3">
                                                        <img 
                                                            src={item.producto.imagen} 
                                                            alt={item.producto.nombre} 
                                                            className="img-fluid rounded" 
                                                            style={{ width: '80px', height: '80px', objectFit: 'contain' }}
                                                        />
                                                        <div>
                                                            <h6 className="mb-1">{item.producto.nombre}</h6>
                                                            <span className="text-muted small">
                                                                Precio unitario: {precioUnit.toFixed(2)} €
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Selector de cantidad y botón eliminar */}
                                                    <div className="d-flex align-items-center gap-3">
                                                        <div className="d-flex align-items-center gap-1">
                                                            <label htmlFor={`cant-${item.producto._id}`} className="small text-muted">
                                                                Cant:
                                                            </label>
                                                            <input 
                                                                id={`cant-${item.producto._id}`}
                                                                type="number" 
                                                                min={1} 
                                                                max={10} 
                                                                className="form-control form-control-sm text-center" 
                                                                style={{ width: '65px' }}
                                                                value={item.cantidad} 
                                                                onChange={(e) => {
                                                                    const val = parseInt(e.target.value, 10);
                                                                    if (Number.isNaN(val)) return;
                                                                    const cantidadValida = Math.max(1, Math.min(10, val));
                                                                    setCarrito('modificar', { ...item, cantidad: cantidadValida });
                                                                }}
                                                            />
                                                        </div>

                                                        <button 
                                                            type="button" 
                                                            className="btn btn-outline-danger btn-sm"
                                                            onClick={() => setCarrito('eliminar', item)}
                                                        >
                                                            Eliminar
                                                        </button>
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            </div>
                        </div>

                        {/* Resumen del pedido y botón finalizar pedido */}
                        <div className="col-12 col-lg-4">
                            <div className="card shadow-sm">
                                <div className="card-body">
                                    <h5 className="card-title mb-3">Resumen</h5>
                                    <div className="d-flex justify-content-between mb-2">
                                        <span>Subtotal</span>
                                        <span>{(carrito.subtotal ?? 0).toFixed(2)} €</span>
                                    </div>
                                    <div className="d-flex justify-content-between mb-2">
                                        <span>Gastos de envío</span>
                                        <span>{(carrito.gastosEnvio ?? 0).toFixed(2)} €</span>
                                    </div>
                                    <div className="d-flex justify-content-between mb-2">
                                        <span>IVA (21%)</span>
                                        <span>{(carrito.iva ?? 0).toFixed(2)} €</span>
                                    </div>
                                    <hr />
                                    <div className="d-flex justify-content-between fw-bold fs-5 mb-3">
                                        <span>Total</span>
                                        <span>{(carrito.total ?? 0).toFixed(2)} €</span>
                                    </div>

                                    <button 
                                        type="button"
                                        className="btn btn-primary w-100"
                                        disabled={enviando}
                                        onClick={handlerFinalizarPedido}
                                    >
                                        {enviando ? 'Procesando pedido...' : 'Finalizar pedido'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}

export default MostrarCarrito;
