//#region ---------------- MODULO PRINCIPAL DE ENTRADA DE LA APP. DE NODE.JS---------------------------------
/*
    express funciona mediante la secuenciacion de una seria de modulos middleware (en realidad son funciones js) que
    se ejecutan en orden, uno tras otro:
                                    |----------------pipeline de express-----------------------------------------------------...
    peticion del cliente REACT ----> funcion middle-1(req, res, next) ---next()---> funcion middle-2(req, res, next) --next()---> funcion middle-3(req, res, next) -----> ... -----> funcion middle-n(req, res, next)
                                        ||                                                      ||
                                    en parametro "req" objeto HTTP-REQUEST              en parametro "req" objeto HTTP-REQUEST                                                         !!OJO!! la ultima funcion middle-n
                                    del cliente                                         de funcion middle-1 o el original si no lo ha tocado                                    debe generar respuesta al cliente usando
                                    en parametro "res" objeto HTTP-RESPONSE             en parametro "res" objeto HTTP-RESPONSE                                                 su parametro "res"
                    <-----------------------------|                                                 |
                    <-------------------------------------------------------------------------------|

    para configurar el pipeline de express se emplean metodos de la clase Application de express:
        .use( ['/ruta'], function(req, res, next){ ...... } )) ----> el metodo .use() registra una funcion middleware que
                            se ejecutara cuando la ruta de la peticion del cliente coincida con la ruta indicada en el primer argumento
                            si no se pone ruta, la funcion middleware se ejecutara para cualquier ruta de peticion del cliente

        .get( ['/ruta'], function(req, res, next){ ...... } )) 
        .post( ['/ruta'], function(req, res, next){ ...... } )) 
        ...

    REGLA CONFIG PIPELINE EXPRESS:
    ------------------------------
     - poner las funciones middleware que se ejecutan para cualquier ruta al principio de la pipeline
      (pq suelen servir para añadir variables al objeto "req" o comprobar cabeceras de la pet.cliente,etc) No generan respuesta.
    
    - poner las funciones middleware que se ejecutan para rutas concretas al final de la pipeline, especificando el metodo HTTP
    por el que se accede a la ruta (get, post, put, delete, etc). Estas funciones middleware suelen generar respuesta al cliente.


*/      
//#endregion ------------------------------------------------------------------------------------------------
require('dotenv').config(); //<---- lee el fichero .env y crea variables de entorno, accesible mediante objeto "process.env",
                            // por ejemplo process.env.MONGODB_URL


const mongodb=require('mongodb'); //<--- el modulo mongodb exporta un objeto que contiene la clase MongoClient y otras clases y funciones
const express=require('express'); 
const cookieParser=require('cookie-parser');  //<--- el modulo cookie-parser exporta una funcion q al ejecutarse devuelve una funcion
                                              //middleware q extrae de la cabecera HTTP-REQUEST del cliente las cookies y las pone en
                                              // el objeto "req" en propiedad .cookies" en forma de objeto javascript
                                              
const cors=require('cors'); //<--- el modulo cors exporta una funcion q al ejecutarse devuelve una funcion
                           //middleware q añade cabeceras HTTP-RESPONSE a la respuesta del servidor web para permitir
                           //que el cliente REACT pueda hacer peticiones HTTP al servidor web express aunque este
                           //se encuentre en un dominio distinto al del cliente REACT


const bcrypt=require('bcrypt'); //<--- el modulo bcrypt exporta un objeto que contiene funciones para generar hash de passwords y comprobarlos
const jsonwebtoken=require('jsonwebtoken'); //<--- el modulo jsonwebtoken exporta un objeto que contiene funciones para generar y comprobar tokens JWT

const webServer=express(); //<--- de la ejecucion de la funcion express() se obtiene un objeto que representa el servidor web
                           // es un objeto Application de express: https://expressjs.com/en/5x/api/application/
    

const mongoCliente=new mongodb.MongoClient(process.env.MONGODB_URL); //<--- cliente para conectarnos a mongodb

//---------------------- CONFIG PIPELINE EXPRESS -----------------------------

webServer.use(cookieParser()); //<--- 1º funcion middleware de la PIPELINE    
webServer.use(express.json()); //<--- 2º funcion middleware de la PIPELINE, mete en el objeto "req" una propiedad ".body" con el
                               // contenido del body de la peticion HTTP-REQUEST del cliente, si es JSON    
webServer.use(express.urlencoded({extended:true})); //<--- 3º funcion middleware de la PIPELINE, mete en el objeto "req" una 
                                                            //propiedad ".query" con el valor de los parametros de la query string 
                                                            // de la peticion HTTP-REQUEST del cliente, si es URL-encoded
webServer.use(cors()); //<--- 4º funcion middleware de la PIPELINE habilita CORS

// webServer.use( 
//                 function(req, res,next){ 
//                     console.log('Peticion recibida: ', req.method, req.url);
//                     //res.status(200).send('Hola cliente de React....bienvenido a nuestro servidor express')
//                     next();
//                 } 
//             );


//---------------------- MIDDLEWARES Y HELPERS COMUNES -----------------------------
// Redondeo idéntico al del cliente (CarritoSlice.js) para evitar imprecisiones de coma flotante
const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Middleware de verificación del JWT de sesión
function verificarJWT(req, res, next) {
    try {
        const authHeader = req.headers.authorization || req.headers.Authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(200).send({ codigo: 3, mensaje: 'sesion no valida...', datos: null });
        }

        const token = authHeader.split(' ')[1];
        // Validamos con jsonwebtoken.verify comprobando además el issuer de sesión
        const payload = jsonwebtoken.verify(token, process.env.JWT_SECRET, { issuer: 'PcComponentes-NODESERVER' });

        // Comprobamos que payload._id sea un ObjectId válido
        if (!payload || !payload._id || !mongodb.ObjectId.isValid(payload._id)) {
            return res.status(200).send({ codigo: 3, mensaje: 'sesion no valida...', datos: null });
        }

        req.jwtCliente = payload;
        next();
    } catch (error) {
        return res.status(200).send({ codigo: 3, mensaje: 'sesion no valida...', datos: null });
    }
}


webServer.post(
    '/api/Cliente/Registro',
    async function(req,res,next){
        try{
            const { nombre, email, password }=req.body;
            console.log('datos recibidos desde cliente react...', nombre, email, password);

            //1º paso: conectarse a la base de datos mongodb usando el cliente mongoCliente
            await mongoCliente.connect(); 
            
            //2º paso: en req.body recibo { nombre:'...', email:'...', password:'....'} comprobamos q no existe una cuenta ya
            //   con ese email en la coleccion 'clientes' de la bd, si existe ---> enviar respuesta de error
            const _cliente=await mongoCliente.db(process.env.MONGODB_DBNAME)
                                            .collection('clientes')
                                            .findOne({ 'cuenta.email': email});
            if( _cliente ) throw new Error(`Ya existe una cuenta con el email ${email}`);

            //3º paso: si no existe, generamos hash de la password usando bcrypt.hashSync() 
            //  y creamos un objeto cliente y lo insertamos en coleccion 'clientes' de la bd
            const _resInsert=await mongoCliente.db(process.env.MONGODB_DBNAME)
                                                .collection('clientes')
                                                .insertOne(
                                                    {
                                                        nombre: nombre,
                                                        apellidos:'',
                                                        cuenta:{
                                                            email: email,
                                                            password: bcrypt.hashSync(password, 10), //<--- generamos hash de la password con 10 bytes extra de "sal"
                                                            activada: false,
                                                            telefono:''
                                                        },
                                                        direcciones:[],
                                                        listasFavoritos:[],
                                                        opiniones:[]
                                                    }
                                                );
            console.log('resultado de la insercion en coleccion clientes: ', _resInsert);
            //4º paso: generamos JWT de un solo uso para q el cliente active la cuenta, se manda por email al cliente
            //#region ---------------- envio de email usando mailjet API --------------------------------
            /*
                envio de email: https://dev.mailjet.com/openapi/openapi-mailjet/send-emails/postsendv3
                - hay q mandar en cabecera Authorization: Basic <base64(public_key:private_key)>
                - en el body del POST de la peticion hay q mandar un objeto JSON con el formato que especifica la API
                    {
                    "FromEmail":"pilot@mailjet.com", <---- pmr.aiki@gmail.com (poner el usuario registrado en mailjet)
                    "FromName":"Your Mailjet Pilot", <---- Admin PcComponentes (poner el nombre de la cuenta registrada en mailjet)
                    "Recipients":[
                        {
                        "Email":"passenger@mailjet.com", <--- email del cliente q hemos registrado en la coleccion clientes de la bd
                        "Name":"Passenger 1" <--------------- nombre del cliente
                        }
                    ],
                    "Subject":"Your email flight plan!", <----mensaje de bienvenida al portal, y activacion de cuenta
                    "Text-part":"Dear passenger, welcome to Mailjet! May the delivery force be with you!", <-----------------  no lo rellenamos
                    "Html-part":"<h3>Dear passenger, welcome to Mailjet!</h3><br />May the delivery force be with you!" <---- logo de la tienda, con link con JWT para activar la cuenta
                    }          
            */
            //#endregion --------------------------------------------------------------------------------

            const _codBase64ClavesMailjet=Buffer.from(`${process.env.MAILJET_PUBLIC_KEY}:${process.env.MAILJET_PRIVATE_KEY}`)
                                                .toString('base64');
            
            const _tokenActivacion=jsonwebtoken.sign(
                { 
                    email: email,
                    _id: _resInsert.insertedId
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: '10min'
                }
            );

            const _bodyMail={
                "FromEmail":"pmr.aiki@gmail.com",
                "FromName":"Admin PcComponentes",
                "Recipients":[
                    {
                        "Email":_cliente.cuenta.email,
                        "Name":_cliente.datos.nombre
                    }
                ],
                "Subject":"Bienvenido a PcComponentes",
                "Html-part":`
                    <div>
                        <h1>Bienvenido a PcComponentes</h1>
                        <p>Gracias por registrarte en nuestra tienda.</p>
                    </div>
                    <div>
                        <p> Gracias por registrarte en PcComponentes. Tu cuenta ha sido creada correctamente.</p>
                        <p> Para finalizar el proceso de registro, debes ACTIVAR TU CUENTA. Para ello, haz click en el siuiente</p>
                        <p> enlace: 
                            <a href="http://localhost:3000/api/Cliente/ActivarCuenta?token=${_tokenActivacion}&email=${email}&idCliente=${_resInsert.insertedId}">
                                Activar Cuenta
                            </a>

                            o si no funciona, copia y pega la siguiente URL en tu navegador:
                            <br />
                            http://localhost:3000/api/Cliente/ActivarCuenta?token=${_tokenActivacion}&email=${email}&idCliente=${_resInsert.insertedId}                            
                        </p>
                    </div>
                `
            }

            const peticionMailjet=await fetch(
                'https://api.mailjet.com/v3/send',
                {
                    method:'POST',
                    headers:{
                        'Authorization': `Basic ${_codBase64ClavesMailjet}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(_bodyMail)
                }
            );
            console.log('resultado de la peticion a mailjet: ', peticionMailjet);

            const _bodyRespuestaMailjet=await peticionMailjet.json(); //<--- deserializamos el body de la respuesta de mailjet a un objeto JS
            console.log('Body de la respuesta de Mailjet: ', _bodyRespuestaMailjet);

            if( peticionMailjet.status !== 200 ) throw new Error(`Error al enviar email de activacion de cuenta, status: ${peticionMailjet.status}`);



            //5º paso: generar respuesta al cliente para q revise su bandeja de entrada
            res.status(200).send({ codigo:0, mensaje:'Registro ok, consulta bandeja de entrada de tu email para activar la cuenta' });
        }catch(error){
            console.log('Error al procesar la peticion POST /api/Cliente/Registro: ', error);
            res.status(200).send( { codigo: 1, mensaje: `Error al procesar la peticion de registro: ${error.message}` } );             
        }
    } 
)

webServer.get(
    '/api/Cliente/ActivarCuenta',
    async function(req,res,next){
        try{
            //en la url del mail de activacion, en la querystring:  ? token=... & email=.... & idCliente=....
            //el middleware express.urlencoded() global ha metido en req.query un objeto javascript con esas propiedades:
            const { token, email, idCliente }=req.query;

            //1º paso: comprobar q el token JWT recibido es correcto y no ha caducado, usando jsonwebtoken.verify()
            //2º paso: modificar en coleccion "clientes" de la bd, el documento con _id y email recuperados y cambiar
            //         la propiedad cuenta.activada a true
            //3º paso: generar respuesta al cliente de activacion de cuenta correcta si todo ha ido bien


        } catch(error){
            console.log('Error al procesar la peticion GET /api/Cliente/ActivarCuenta: ', error);
            res.status(200).send( { codigo: 1, mensaje: `Error al procesar la peticion de activacion de cuenta: ${error.message}` } )
        }
    }
)

webServer.post(
    '/api/Cliente/Login',
    async function(req,res,next){
        try{
            // El cliente de REACT envia en el body: { email, password }
            const { email, password } = req.body || {};

            // Validamos que se hayan proporcionado ambos campos requeridos
            if (!email || !password) {
                return res.status(200).send({
                    codigo: 1,
                    mensaje: 'email o password incorrectos',
                    datos: null
                });
            }

            // Conectarse a la bd
            await mongoCliente.connect();

            // Buscar en la coleccion 'clientes' por email
            const _cliente = await mongoCliente.db(process.env.MONGODB_DBNAME)
                                            .collection('clientes')
                                            .findOne({ 'cuenta.email': email });

            if (!_cliente) {
                return res.status(200).send({
                    codigo: 1,
                    mensaje: 'email o password incorrectos',
                    datos: null
                });
            }

            // Comprobamos la password antes que la activacion para no filtrar informacion de cuentas existentes.
            // Verificamos primero que cuenta.password exista para evitar excepciones con bcrypt.
            if (!_cliente.cuenta?.password || !bcrypt.compareSync(password, _cliente.cuenta.password)) {
                return res.status(200).send({
                    codigo: 1,
                    mensaje: 'email o password incorrectos',
                    datos: null
                });
            }

            // Si las credenciales son correctas, comprobamos si la cuenta esta activada
            if (!_cliente.cuenta?.activada) {
                return res.status(200).send({
                    codigo: 2,
                    mensaje: 'cuenta no activada',
                    datos: null
                });
            }

            // Generamos token JWT manteniendo payload, issuer y caducidad
            const _token = jsonwebtoken.sign(
                {
                    email: _cliente.cuenta.email,
                    _id: _cliente._id
                },
                process.env.JWT_SECRET,
                { issuer: 'PcComponentes-NODESERVER', expiresIn: '30min' }
            );

            // Por seguridad, el cliente nunca debe llevar la password (ni su hash)
            delete _cliente.cuenta.password;

            // Respuesta con login correcto
            return res.status(200).send({
                codigo: 0,
                mensaje: 'login correcto',
                datos: {
                    cliente: _cliente,
                    token: _token
                }
            });

        } catch(error){
            console.error('Error al procesar la peticion POST /api/Cliente/Login: ', error);
            // Fallo inesperado: no exponemos detalles internos del error
            res.status(200).send({
                codigo: 4,
                mensaje: 'Error interno del servidor al procesar el login',
                datos: null
            });
        }
    }
)


//#region --------------------- LOGIN CON GOOGLE ---------------------------------------------------
//HAY Q HABILITAR DOS ENPOINTS PARA LOGIN CON GOOGLE:
// 1º: /api/Cliente/LoginGoogle  <---- el cliente de REACT envia un objeto con el token de google, lo valida y genera JWT para la app
// 2º: /api/Cliente/LoginGoogleCallback <---- endpoint con el q intercambiamos datos el servidor de google y nodejs

//1º)crear cliente oauth con credenciales creadas en google-cloud-console; instalamos paquete: googleapis
const {google}=require('googleapis');

const oauth2Client=new google.auth.OAuth2(
    process.env.GOOGLE_OAUTH_CLIENT_ID,
    process.env.GOOGLE_OAUTH_CLIENT_SECRET,
    'http://localhost:3000/api/Cliente/LoginGoogleCallBack'
);


webServer.get(
    '/api/Cliente/LoginGoogle',
    async function(req,res,next){
        try{
            //1º) solicitamos url de login a google para despues recuperar info del perfil, .... <== scopes definidos en la API
            //habilitada para sacar info del perfil del usuario de google q se loguee:
            //  https://developers.google.com/people/api/rest/v1/people/get?apix_params=%7B%22resourceName%22%3A%22people%2Fme%22%2C%22personFields%22%3A%22emailAddresses%2Cphotos%2CphoneNumbers%22%7D#authorization-scopes
            const urlLogin=oauth2Client.generateAuthUrl(
                {
                    access_type: 'offline', //<--- para q google nos de un refresh token, si no, solo nos da un access token q caduca en 1 hora
                    scope:[
                        'https://www.googleapis.com/auth/userinfo.email',
                        'https://www.googleapis.com/auth/userinfo.profile',
                        'https://www.googleapis.com/auth/user.phonenumbers.read'
                    ]

                }
            );
            //console.log('url de login a google para hacer login y q devuelvo al usuario: ', urlLogin);
            res.status(200).send({ codigo:0, mensaje:'url de login a google generada correctamente', datos:{ url: urlLogin } });
            
            //2º)usando ese cliente solicitar url de login a google 

        }catch(error){
            console.log('Error al procesar la peticion GET /api/Cliente/LoginGoogle: ', error);
            res.status(200).send( { codigo: 1, mensaje: `Error al procesar la peticion de login con google: ${error.message}` } )
        }

    }
)

//cuando el usuario se autentifica en google de forma correcta, google manda un conjunto de datos por GET a la url de callback
//q hemos definido en el proyecto de google-cloud y en el cliente de oauh2
webServer.get(
    '/api/Cliente/LoginGoogleCallBack',
    async function(req,res,next){
        try{
            //1º) google nos manda por querystring un "code" q es un token de acceso q caduca en 1 minuto, lo usamos para pedir a google
            //   un access token y un refresh token (si access_type: 'offline' en la url de login)
            const datosManadosGoogle=req.query;
            console.log('code recibido desde google: ', datosManadosGoogle.code);

            //solicitiamos tokens JWT de acceso a APIS habilitadas en el proyecto usando dicho codigo:

            const objetoGetTokensReposne=await oauth2Client.getToken(datosManadosGoogle.code)
            
            // console.log('respuesta de google con access token y refresh token y mas datos....: ', objetoGetTokensReposne);
            // console.log('tokens:', objetoGetTokensReposne.tokens);

            //solicito con esos tokens de acceso, a traves del cliente de oauth la info del perfil del usuario:
            oauth2Client.setCredentials(objetoGetTokensReposne.tokens);
            const peopleApi=google.people({ version:'v1', auth: oauth2Client });

            const userInfo= await peopleApi.people.get(
                {
                    resourceName: 'people/me',
                    personFields: 'emailAddresses,names,photos,phoneNumbers'
                }
            );

            console.log('info del perfil del usuario logueado en google: ', userInfo);
            const datosUsuarioGoogle={
                nombre: userInfo.data.names[0].displayName || '',
                apellidos: userInfo.data.names[0].familyName || '',
                cuenta:{
                    email: userInfo.data.emailAddresses[0].value,
                    password:'',
                    activada: true,
                    icono: userInfo.data.photos[0].url || '',
                    telefono: userInfo.data.phoneNumbers?.[0].value || ''
                },
                direcciones:[],
                favoritos:[],
                opiniones:[],
                pedidos:[]
            }

            console.log('datos del usuario logueado en google: ', datosUsuarioGoogle);
            //deberia almacenar esta info en la bd (si no existe ya!!!!)


            //generar token de sesion JWT firmado por mi
            const tokenSesion=jsonwebtoken.sign(
                {
                    email: datosUsuarioGoogle.cuenta.email,
                    _id:''
                },
                process.env.JWT_SECRET,
                { expiresIn: '1h' }
            );
            console.log('token de sesion generado para el usuario logueado en google: ', tokenSesion);
            //mandar al cliente de REACT el token y los datos del usuario para q los muestre en la app

            //OJO!!! si mando un JSON se pinta tal cual en el popup del navegador con la url de google pq no es capaz de interpretarlo
            //res.status(200).send({ codigo:0, mensaje:'login con google correcto', datos:{ cliente: datosUsuarioGoogle, token:'' } });
            //....tengo q mandar html con un script q al ejecutarse envie los datos a la ventana padre, el componente de REACT:
            res.status(200).send(`
                <html>
                    <body>
                        <script>
                            window.opener.postMessage(
                                { 
                                    codigo:0, 
                                    mensaje:'login con google correcto', 
                                    datos: ${JSON.stringify({ cliente: datosUsuarioGoogle, token: tokenSesion })} 
                                },'*'     
                            )
                        </script>
                    </body>
                </html>
                `)  

        }catch(error){
            console.log('Error al procesar la peticion GET /api/Cliente/LoginGoogleCallBack: ', error);
            //res.status(200).send( { codigo: 1, mensaje: `Error al procesar la peticion de login con google: ${error.message}` } )
            res.status(200).send(`
                <html>
                    <body>
                        <script>
                            window.opener.postMessage(
                                { 
                                    codigo:1, 
                                    mensaje:'Error al procesar la peticion de login con google: ${error.message}', 
                                    datos: null 
                                },'*'  
                            )
                        </script>
                    </body>
                </html>
                `)  



        }

    }
)


//#endregion --------------------- LOGIN CON GOOGLE ---------------------------------------------------




webServer.post(
    '/api/Cliente/FinalizarPedido',
    verificarJWT,
    async function(req, res, next) {
        try {
            const { items } = req.body || {};

            // Validamos que items sea un array no vacío
            if (!Array.isArray(items) || items.length === 0) {
                return res.status(200).send({ codigo: 1, mensaje: 'datos de items no validos', datos: null });
            }

            // Validamos que cada item tenga un ObjectId válido y cantidad entera entre 1 y 10
            for (const item of items) {
                if (!item || !item.idProducto || !mongodb.ObjectId.isValid(item.idProducto)) {
                    return res.status(200).send({ codigo: 1, mensaje: 'datos de items no validos', datos: null });
                }
                if (!Number.isInteger(item.cantidad) || item.cantidad < 1 || item.cantidad > 10) {
                    return res.status(200).send({ codigo: 1, mensaje: 'datos de items no validos', datos: null });
                }
            }

            await mongoCliente.connect();
            const db = mongoCliente.db(process.env.MONGODB_DBNAME);

            // Verificamos que el cliente exista antes de insertar el pedido
            const clienteId = new mongodb.ObjectId(req.jwtCliente._id);
            const clienteExistente = await db.collection('clientes').findOne({ _id: clienteId });
            if (!clienteExistente) {
                return res.status(200).send({ codigo: 3, mensaje: 'sesion no valida...', datos: null });
            }

            // Recuperamos los productos de la BD para calcular los precios sin confiar en datos del cliente
            const itemsPedido = [];
            let subtotalAcumulado = 0;

            for (const item of items) {
                const prodDoc = await db.collection('productos').findOne({ _id: new mongodb.ObjectId(item.idProducto) });
                if (!prodDoc) {
                    return res.status(200).send({ codigo: 1, mensaje: `Producto no encontrado: ${item.idProducto}`, datos: null });
                }

                // Cálculo del precio unitario con posibles descuentos
                const precio = Number(prodDoc.precio) || 0;
                let precioUnitario = precio;
                if (prodDoc.descuento?.tieneDescuento) {
                    const porcentaje = Number(prodDoc.descuento.porcentaje) || 0;
                    precioUnitario = precio - (precio * porcentaje / 100);
                }
                precioUnitario = redondear(precioUnitario);

                itemsPedido.push({
                    idProducto: prodDoc._id,
                    nombre: prodDoc.nombre,
                    precioUnitario: precioUnitario,
                    cantidad: item.cantidad
                });

                subtotalAcumulado += (precioUnitario * item.cantidad);
            }

            const subtotal = redondear(subtotalAcumulado);
            const gastosEnvio = subtotal < 50 ? 4.99 : 0;
            const iva = redondear(subtotal * 0.21);
            const total = redondear(subtotal + gastosEnvio + iva);

            // Insertamos el nuevo pedido en la colección 'pedidos'
            const nuevoPedidoDoc = {
                idCliente: clienteId,
                fecha: new Date(),
                items: itemsPedido,
                subtotal: subtotal,
                gastosEnvio: gastosEnvio,
                iva: iva,
                total: total,
                estado: 'pendiente'
            };

            const resInsertPedido = await db.collection('pedidos').insertOne(nuevoPedidoDoc);

            // Añadimos el id del pedido al array pedidos del cliente ($push lo crea si no existe)
            await db.collection('clientes').updateOne(
                { _id: clienteId },
                { $push: { pedidos: resInsertPedido.insertedId } }
            );

            const pedido = {
                _id: resInsertPedido.insertedId,
                ...nuevoPedidoDoc
            };

            return res.status(200).send({
                codigo: 0,
                mensaje: 'pedido creado',
                datos: {
                    pedido: pedido
                }
            });

        } catch (error) {
            console.error('Error al procesar POST /api/Cliente/FinalizarPedido: ', error);
            res.status(200).send({
                codigo: 4,
                mensaje: 'Error interno del servidor al procesar el pedido',
                datos: null
            });
        }
    }
);


webServer.get(
               '/api/Tienda/Categorias', 
                async function(req, res, next){
                    try{
                        const {pathCat='principales'}=req.query;

                        //1º paso: conectarse a la base de datos mongodb usando el cliente mongoCliente
                        await mongoCliente.connect();

                        //2º paso: obtener de la coleccion 'categorias' los documentos/objetos categoria que me pida el cliente 
                        //necesito un patron de busqueda para la query:
                        const patron=pathCat=='principales' ? /^\d+$/ : new RegExp(`^${pathCat}-\\d+$`); //<--- si pathCat es 'principales' busco categorias de 1º nivel, sino busco subcategorias de 2º nivel
                        const categorias=await mongoCliente.db(process.env.MONGODB_DBNAME)
                                                            .collection('categorias')
                                                            .find({ pathCat: {$regex: patron} })
                                                            .toArray();

                        //3º paso: enviar al cliente la respuesta HTTP-RESPONSE con el array de categorias en formato JSON
                        res.status(200).send( { codigo: 0, mensaje: `categorias de ${pathCat} recuperadas ok`, datos: { categorias: categorias } } );
                    
                    }catch(error){
                        console.log('Error al procesar la peticion GET /api/Tienda/Categorias: ', error);
                        res.status(200).send( { codigoOperacion: 1, mensaje: `Error al obtener las categorias: ${error.message}` } )
                    }

                }
)
                
webServer.get('/api/Tienda/Productos', async function(req,res,next){
    try{
        console.log(`Peticion entrante: ${req.method} ${req.url}`);
        //1º paso: conectarme a la BD, usando un cliente de conexion a MongoDB: mongodb<--- driver nativo para nodejs de mongodb
        await mongoCliente.connect();
        //2º paso: realizar la operacion contra la BD
        const _productos=await mongoCliente.db(process.env.MONGODB_DBNAME)
                                                    .collection('productos')
                                                    .find({pathCategoria: req.query.pathCat})
                                                    .toArray();
        //3º paso: devolver la respuesta al cliente con el resultado de la operacion contra la BD
        console.log('Productos recuperados de la BD: ', _productos);
        res.status(200).send(
            {
                codigo:0, //<----- codigo de resultado de la operacion contra la bd, si es 0=ok, en caso contrario sera un error
                mensaje:'productos recuperados correctamente',
                datos:{
                    productos:_productos
                }
            }
        );
    } catch(error){
        console.log(`Error al recuperar productos de la BD: ${error}`);
        res.status(200).send( { codigo: 1, mensaje: `Error al recuperar productos de la BD: ${error}`, datos: { productos:[] } } );
    }
})

webServer.get('/api/Tienda/Producto/:idProd', async function(req,res,next){
    try{
        const { idProd } = req.params;
        console.log(`Peticion entrante: ${req.method} ${req.url} idProducto:${idProd}`);
        
        await mongoCliente.connect();
        const _producto=await mongoCliente.db(process.env.MONGODB_DBNAME)
                                                    .collection('productos')
                                                    .findOne({ _id: new mongodb.ObjectId(idProd) });

        if (!_producto) throw new Error('Producto no encontrado');
        

        res.status(200).send(
            {
                codigo:0,
                mensaje:'Producto recuperado correctamente',
                datos:{
                    producto:_producto
                }
            }
        );
    } catch(error){
        console.log(`Error al recuperar producto de la BD: ${error}`);
        res.status(200).send( { codigo: 1, mensaje: `Error al recuperar producto de la BD: ${error}`, datos: null } );
    }
})


//para ponerlo en funcionamiento, debemos invocar al metodo .listen() de la clase Application
//-1º argumento: el puerto a abrir para los clientes y poder aceptar peticiones HTTP
//-2º argumento: una funcion callback que se ejecuta cuando el servidor web ha sido iniciado y esta escuchando peticiones
webServer.listen(
    3000,
    error => {
        if(error){
            console.log('Error al iniciar el servidor web express: ', error);
        } else {
            console.log('---- Servidor web express iniciado correctamente, escuchando peticiones en el puerto 3000 --- ')
        }
    }
);


