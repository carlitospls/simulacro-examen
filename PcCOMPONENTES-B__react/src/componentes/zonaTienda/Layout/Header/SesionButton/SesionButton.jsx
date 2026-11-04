import useStore from '../../../../../stateGlobal/zustandStateSlices.js';

function SesionButton({funcNav:navigate, email, icono}) {
    // Obtenemos estado de sesión y funciones de reset desde el store de Zustand
    const { sesionIniciada, resetSesion, resetDatosCliente, resetCarrito } = useStore();

    if (!sesionIniciada) {
        return (
            <button className="btn btn-light btn-sm" onClick={ ()=> navigate('/Cliente/LoginRegistro')}>
                <i className="fa-regular fa-user"></i> Mi Cuenta
            </button>
        );
    }

    return (
        <div className="dropdown">
            <button 
                className="btn btn-light btn-sm dropdown-toggle" 
                type="button" 
                data-bs-toggle="dropdown" 
                aria-expanded="false"
            >
                <i className="fa-regular fa-user"></i> {email}
            </button>
            <ul className="dropdown-menu">
                <li>
                    <button 
                        type="button" 
                        className="dropdown-item" 
                        onClick={() => navigate('/Cliente/Direcciones')}
                    >
                        Mis direcciones
                    </button>
                </li>
                <li>
                    <button 
                        type="button" 
                        className="dropdown-item" 
                        onClick={() => {
                            resetSesion();
                            resetDatosCliente();
                            resetCarrito();
                            navigate('/');
                        }}
                    >
                        Cerrar sesion
                    </button>
                </li>
            </ul>
        </div>
    );
}

export default SesionButton;
