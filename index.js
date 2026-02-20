const express = require("express")
const cors = require("cors")

const app = express()
const PORT = 3000
const TIMEOUT = 5000

app.use(cors())
app.use(express.json())

let servers = {}
let totalTimeouts = 0

app.post("/register", (req, res) => {
    const { id, url } = req.body

    if (!id || !url) {
        return res.status(400).json({error: "SE REQUIERE ID Y URL"})
    }

    servers[id] = {
        id,
        url,
        lastPulse: Date.now()
    }

    console.log(`servidor regiistrado`)

    res.json({message: "registrado"})
})

app.post("/pulse", (req, res) => {
        const { id } = req.body
        if(!servers[id]){
            return res.status(400).json({error: "no se encuentra el server"})
        }

        servers[id].lastPulse = Date.now()

        res.json({ message: "pulsorecibido"})
        console.log("pulso recibido")


})

app.get("/servers", (req, res) => {
    const now = Date.now()

    res.json(servers)

})

app.get("/metrics", (req, res) => {
    res.json({
        totalServers: Object.keys(servers).length,
        totalTimeouts
    })

})

app.get("/", (req, res) => {

res.send(`
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Coordinator Dashboard</title>

<style>

body{
    font-family: Arial;
    background-color: #0f172a;
    color: white;
    padding: 20px;
}

h1{
    color: #38bdf8;
}

table{
    width: 100%;
    border-collapse: collapse;
    margin-top: 20px;
}

th, td{
    padding: 10px;
    border: 1px solid #334155;
    text-align: center;
}

th{
    background-color: #1e293b;
}

.active{
    color: #22c55e;
    font-weight: bold;
}

.inactive{
    color: #ef4444;
    font-weight: bold;
}

.metrics{
    margin-top: 20px;
    padding: 15px;
    background-color: #1e293b;
}

</style>

</head>
<body>

<h1>Coordinator Dashboard</h1>

<div class="metrics">
<p>Total servers rastreados: <span id="totalServers">0</span></p>
<p>Servidores activos: <span id="activeServers">0</span></p>
<p>Total timeouts: <span id="timeouts">0</span></p>
<p>Timestamp: <span id="timestamp">0</span></p>
</div>

<table>
<thead>
<tr>
<th>ID</th>
<th>URL</th>
<th>Último heartbeat (ms)</th>
<th>Estado</th>
</tr>
</thead>

<tbody id="serversTable">
</tbody>

</table>

<script>

async function actualizarDashboard(){

    try{

        const serversRes = await fetch("/servers")
        const metricsRes = await fetch("/metrics")

        const servers = await serversRes.json()
        const metrics = await metricsRes.json()

        const now = Date.now()

        const table = document.getElementById("serversTable")
        table.innerHTML = ""

        let activeCount = 0

        for(let id in servers){

            const server = servers[id]

            const diff = now - server.lastPulse

            const activo = diff < 5000

            if(activo) activeCount++

            const row = \`
                <tr>
                    <td>\${server.id}</td>
                    <td>\${server.url}</td>
                    <td>\${diff}</td>
                    <td class="\${activo ? "active":"inactive"}">
                        \${activo ? "Activo":"Timeout"}
                    </td>
                </tr>
            \`

            table.innerHTML += row

        }

        document.getElementById("totalServers").innerText = metrics.totalServers
        document.getElementById("activeServers").innerText = activeCount
        document.getElementById("timeouts").innerText = metrics.totalTimeouts
        document.getElementById("timestamp").innerText = new Date().toLocaleString()

    }
    catch(error){

        console.error(error)

    }

}

setInterval(actualizarDashboard, 1000)

actualizarDashboard()

</script>

</body>
</html>
`)
})


setInterval(() => {
    const now = Date.now()

   for (let id in servers) {
        if (now - servers[id].lastPulse > TIMEOUT) {
            delete servers[id]
            totalTimeouts++
        }
   }
}, 10000)

app.listen(PORT, () => {
    console.log("Coordinator corriendo en ${PORT}")
})