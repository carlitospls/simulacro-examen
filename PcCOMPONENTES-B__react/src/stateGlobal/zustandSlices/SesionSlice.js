//exporto muncion q cuando se ejecuta devuelve el objeto a incrustar en el state global de zustand, 
// Eliminamos setters vacíos del initialState para que el reset no anule las funciones del store
const initialSessionState={
    accessToken:'',
    refreshToken:'',
    sesionIniciada:false
}


export const SesionSlice=(set, get, store)=>{
    return {
        ...initialSessionState,
        setAccessToken: (nuevoAccessToken) => set( stateAnterior => ({...stateAnterior, accessToken: nuevoAccessToken })),
        setRefreshToken: (nuevoRefreshToken) => set( stateAnterior => ({...stateAnterior, refreshToken: nuevoRefreshToken })),
        setSesionIniciada: (nuevoValorSesionIniciada) => set( stateAnterior => ({...stateAnterior, sesionIniciada: nuevoValorSesionIniciada })),
        resetSesion: () => set( stateAnterior => ({...stateAnterior, ...initialSessionState })),

    } //<<---- objeto a incrustar en el state global
}
