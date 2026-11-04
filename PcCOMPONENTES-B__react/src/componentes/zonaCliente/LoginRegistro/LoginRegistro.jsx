import './LoginRegistro.css';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import useStore  from '../../../stateGlobal/zustandStateSlices';

function LoginRegistro(){
    
    // Variables para el control de errores/éxito y popup de Google
    const [mensajeError, setMensajeError] = useState('');
    const [mensajeExito, setMensajeExito] = useState('');
    const poppupGoogle=useRef(null);

    const { setDatosCliente, setAccessToken, setRefreshToken, setSesionIniciada } = useStore();
    
    const navigate = useNavigate();
    const [enLogin, setEnLogin] = useState(false);
    const [ formData, setFormData ] = useState( 
        {
            nombre: '',
            email: '',
            password: '',
            repetirPassword: ''
        } 
    );

    useEffect(
        ()=>{
            function handlerMessageFromPopup(evento){
                // Filtramos por origen para ignorar mensajes de extensiones u orígenes no autorizados
                if (evento.origin !== 'http://localhost:3000') return;

                console.log('mensaje recibido del popup: ', evento);
                const { codigo, mensaje, datos } = evento.data || {};
                if(codigo === 0){
                    evento.source?.close();
                    
                    // Guardamos en el state global datos del cliente, accessToken y activamos sesión iniciada
                    setDatosCliente(datos.cliente);
                    setAccessToken(datos.token);
                    setSesionIniciada(true);

                    navigate('/');
                } else {
                    evento.source?.close();
                    setMensajeError(mensaje || 'Error al autenticar con Google');
                }
            }

            window.addEventListener('message', handlerMessageFromPopup);
            return ()=>{
                window.removeEventListener('message', handlerMessageFromPopup);
                if(poppupGoogle.current && !poppupGoogle.current.closed){
                    poppupGoogle.current.close();
                }
            }
        },
        []
    );

    const camposFormulario=[
        { id: "nombre", label: "Nombre", type: "text", apareceEnLogin: false },
        { id: "email", label: "Email", type: "email", apareceEnLogin: true },        
        { id: "password", label: "Password", type: "password", apareceEnLogin: true },
        { id: "repetirPassword", label: "Repetir Password", type: "password", apareceEnLogin: false }
    ];

    function changeInputs(ev){
        setFormData( { ...formData, [ev.target.id]: ev.target.value } );
    }

    async function handlerSubmitForm(){
        setMensajeError('');
        setMensajeExito('');
        try{
            const _url = `http://localhost:3000/api/Cliente/${ enLogin ? 'Login' : 'Registro' }`;
            const _petServer=await fetch(_url,{
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const _respServer=await _petServer.json();
            
            console.log('respuesta del server: ', _respServer);
            if(_respServer.codigo !== 0){
                setMensajeError(_respServer.mensaje || 'Error en la petición');
                return;
            }

            if (enLogin) {
                // Login correcto: guardamos en Zustand y redirigimos a la Home
                setDatosCliente(_respServer.datos.cliente);
                setAccessToken(_respServer.datos.token);
                setSesionIniciada(true);
                navigate('/');
            } else {
                // Registro correcto: mostramos feedback sin redirigir
                setMensajeExito(_respServer.mensaje || 'Registro completado con éxito');
            }
        } catch (error) {
            console.error('Error al enviar el formulario: ', error);
            setMensajeError(error.message || 'Error de conexión con el servidor');
        }
    }

    async function handlerLoginGoogle(){
        try{
            setMensajeError('');
            setMensajeExito('');
            const petServer=await fetch('http://localhost:3000/api/Cliente/LoginGoogle');
            const respServer=await petServer.json();
            if(respServer.codigo !==0) throw new Error(respServer.mensaje);

            poppupGoogle.current=window.open(respServer.datos.url,'login with google','width=600,height=600');

        } catch (error) {
            console.error('Error al iniciar sesión con Google: ', error);
            setMensajeError(error.message || 'Error al iniciar sesión con Google');
        }
    }

    return <div className="container">
                <div className="row">
                    <div className="col-12 d-flex flex-row align-items-center justify-content-center">
                        <img src="/imagenes/logo_pccomponentes.png" alt="logo" className="img-fluid" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}/>
                    </div> 
                </div>

                <div className="row">
                    {/*imagen lateral al lado del form */}
                    <div className="col-6 d-flex flex-row align-items-center justify-content-center">
                        <img src="/imagenes/img_laterlal_loginregistro.png" alt="logo" className="img-fluid"/>
                    </div>

                    {/*formulario login/registro */}
                    <div className="col-6">
                        <div className="container">
                            <div className="row"><div className="col"><h4><strong> { enLogin ? "Iniciar sesión" : "Crear cuenta" }</strong></h4></div></div>
                            
                            {/* ..... div para mostrar mensajes de error del server ..... */}
                            <div className="row">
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
                            </div>

                            <div className="row m-3">
                                <div className="col d-grid gap-1">
                                    <button type="button" 
                                            id="btnlogingmail"  
                                            className="btn btn-light btn-sm"
                                            onClick={ handlerLoginGoogle} >
                                                 <img  src="/imagenes/boton_login_GMAIL.png"/>
                                    </button>
                                </div>
                            </div>
                            
                            <div className="row"><div className="col m-4 d-flex flex-row align-items-center justify-content-center"><h6><span> O bien </span></h6></div></div>


                            <div className="row">
                                <div className="col-12">
                                {
                                    camposFormulario.filter( campo => enLogin ? campo.apareceEnLogin : true )
                                                    .map( campo => (
                                                                    <div className="form-floating m-4" key={campo.id}>
                                                                        <input type={campo.type} 
                                                                                id={campo.id} 
                                                                                className="form-control" 
                                                                                placeholder={`${campo.label}*`} 
                                                                                onChange={ changeInputs }/>
                                                                        <label  htmlFor={campo.id}>{campo.label}:</label>
                                                                    </div>
                                                                )
                                    )
                                }
                                {       
                                    ! enLogin &&
                                    <>                           
                                        <div className="form-check">
                                            <input className="form-check-input" type="checkbox" value="" id="flexCheckDefault"/>
                                            <label className="form-check-label" htmlFor="flexCheckDefault">
                                                He leido y acepto la <a href="">politica de privacidad</a>
                                            </label>
                                        </div>

                                        <div className="form-check">
                                            <input className="form-check-input" type="checkbox" value="" id="flexCheckChecked"/>
                                            <label className="form-check-label" htmlFor="flexCheckChecked">
                                                Recibir <strong>descuentos exclusivos</strong>, novedades y tendencias por e-mail. Me puedo dar de baja desde mi panel.
                                            </label>
                                        </div>                                
                                    </>
                                }
                                </div>
                            </div>

                            {/*---------------------------------- */}
                            <div className="row m-4">
                                <div className="col-12 d-flex flex-row align-items-center justify-content-center">
                                        <button className="btn pccomponentes-primary w-100" onClick={ handlerSubmitForm}>
                                            {
                                                ! enLogin ? "Crear cuenta" : "Iniciar Sesion"
                                            }
                                        </button>

                                </div>
                            </div>

                            <hr/>
                            <div className="row m-4">
                                <div className="col-12 d-flex flex-row align-items-center justify-content-center">
                                    <strong>
                                        {
                                            enLogin ? "¿Eres nuevo clilente?" : "Ya tengo una cuenta"
                                        }
                                    </strong>
                                </div>
                            </div>

                            <div className="row m-4">
                                <div className="col-12 d-flex flex-row align-items-center justify-content-center">
                                        <button className="btn btn-outline-secondary w-100" onClick= { ()=> {
                                            setEnLogin(!enLogin);
                                            setMensajeError('');
                                            setMensajeExito('');
                                        } }>
                                            {
                                                enLogin ? "Crear cuenta" : "Iniciar Sesion"
                                            }
                                        </button>

                                </div>
                            </div>




                        </div>
                    </div>

                </div>

          </div>
}

export default LoginRegistro;
