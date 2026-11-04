// Eliminamos password del estado inicial por seguridad y setters vacíos para no anularlos al resetear
const initialStateCliente = {
    datosCliente:{
        nombre:'',
        apellidos:'',
        cuenta:{
            email:'',
            activada: false,
            fechaCreacion: 0,
            imagenAvatar:''
        },
        direcciones:[],
        pedidos:[],
        opiniones:[],
        favoritos:[]
    }
}

export const ClienteSlice=(set, get, store)=>{

    return {
        ...initialStateCliente,
        setDatosCliente: (nuevosDatos) => set( stateAnterior => ({...stateAnterior, datosCliente: { ...stateAnterior.datosCliente, ...nuevosDatos }})),
        resetDatosCliente: () => set( stateAnterior => ({...stateAnterior, ...initialStateCliente })),
    } //<--- objeto a incrustar en el state global
}
