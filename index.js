const express = require("express")
const cors = require("cors")

const app = express()
const PORT = 3000
const TIMEOUT = 7000
const REPLICATION_TIMEOUT = 10000

app.use(cors())
app.use(express.json())

let backups = []
let servers = {}
let totalTimeouts = 0

let isPrimary = true
let lastReplication = Date.now()


app.post("/register", (req, res) => {

    const { id, url } = req.body

    if (!id || !url) {
        return res.status(400).json({ error: "SE REQUIERE ID Y URL" })
    }

    servers[id] = {
        id,
        url,
        lastPulse: Date.now()
    }

    replicateToBackups()

    res.json({ message: "registrado" })
})

app.post("/pulse", (req, res) => {

    const { id } = req.body

    if (!servers[id]) {
        return res.status(400).json({ error: "no se encuentra el server" })
    }

    servers[id].lastPulse = Date.now()

    replicateToBackups()

    res.json({ message: "pulsorecibido" })
})



app.get("/servers", (req, res) => {
    res.json(servers)
})

app.get("/metrics", (req, res) => {
    res.json({
        totalServers: Object.keys(servers).length,
        totalTimeouts
    })
})

app.get("/backups", (req, res) => {
    res.json(backups)
})

app.get("/status", (req, res) => {
    res.json({ isPrimary })
})



app.post("/register-backup", (req, res) => {

    let { url } = req.body

    if (!url) {
        return res.status(400).json({ error: "URL requerida" })
    }

    url = url.trim().replace(/\/$/, "")

    if (!backups.includes(url)) {
        backups.push(url)
        console.log("Backup registrado:", url)
    }

    res.json({ message: "Backup registrado", backups })
})

app.delete("/delete-backup", (req, res) => {

    let { url } = req.body

    if (!url) {
        return res.status(400).json({ error: "URL requerida" })
    }

    url = url.trim().replace(/\/$/, "")

    backups = backups.filter(b => b !== url)

    console.log("Backup eliminado:", url)

    res.json({
        message: "Backup eliminado",
        backups
    })

})

app.post("/replicate", (req, res) => {

    const workers = req.body

    for (let worker of workers) {
        servers[worker.id] = worker
    }

    lastReplication = Date.now()
    isPrimary = false

    console.log("Replicación recibida → ahora soy BACKUP")

    res.json({ message: "Replicación exitosa" })
})

async function replicateToBackups() {

    if (!isPrimary) return

    const workers = Object.values(servers)

    for (let backup of backups) {
        try {
            await fetch(backup + "/replicate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(workers)
            })
        } catch (error) {
            console.log("Error replicando a", backup)
        }
    }
}



setInterval(() => {

    const now = Date.now()

    if (now - lastReplication > REPLICATION_TIMEOUT) {
        if (!isPrimary) {
            console.log("PRIMARY no responde → ahora soy PRIMARY")
        }
        isPrimary = true
    }

}, 3000)



setInterval(() => {

    const now = Date.now()

    for (let id in servers) {
        if (now - servers[id].lastPulse > TIMEOUT) {
            delete servers[id]
            totalTimeouts++
        }
    }

}, 10000)



app.get("/", (req, res) => {

res.send(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Coordinator</title>

<style>

*{margin:0;padding:0;box-sizing:border-box;}

body{
    font-family: Inter, Arial;
    background:#0f172a;
    color:#e2e8f0;
    padding:40px;
}

.header{
    display:flex;
    justify-content:space-between;
    align-items:center;
    margin-bottom:30px;
}

.title{
    font-size:26px;
    font-weight:600;
}

.badge{
    padding:6px 16px;
    border-radius:20px;
    font-size:13px;
    font-weight:600;
    color:white;
}

.cards{
    display:grid;
    grid-template-columns:repeat(auto-fit,minmax(200px,1fr));
    gap:15px;
    margin-bottom:30px;
}

.card{
    background:#1e293b;
    padding:18px;
    border-radius:10px;
    border:1px solid #334155;
}

.card-title{
    font-size:13px;
    color:#94a3b8;
}

.card-value{
    font-size:22px;
    font-weight:600;
    margin-top:6px;
    color:#38bdf8;
}

table{
    width:100%;
    border-collapse:collapse;
    background:#1e293b;
    border-radius:10px;
    overflow:hidden;
    border:1px solid #334155;
}

th, td{
    padding:14px;
    border-top:1px solid #334155;
}

thead{
    background:#020617;
    color:#94a3b8;
}

tr:hover{
    background:#334155;
}

.active{color:#22c55e;font-weight:600;}
.inactive{color:#ef4444;font-weight:600;}

input{
    background:#020617;
    border:1px solid #334155;
    padding:10px;
    border-radius:8px;
    color:white;
    width:300px;
    margin-right:10px;
}

button{
    background:#3b82f6;
    border:none;
    padding:10px 18px;
    border-radius:8px;
    color:white;
    cursor:pointer;
}

button:hover{
    background:#2563eb;
}

ul{
    margin-top:15px;
}

</style>
</head>

<body>

<div class="header">
<div class="title">Coordinator Dashboard</div>
<div id="statusBadge" class="badge">Cargando...</div>
</div>

<div class="cards">
<div class="card"><div class="card-title">Total Workers</div><div id="totalServers" class="card-value">0</div></div>
<div class="card"><div class="card-title">Workers Activos</div><div id="activeServers" class="card-value">0</div></div>
<div class="card"><div class="card-title">Timeouts</div><div id="timeouts" class="card-value">0</div></div>
<div class="card"><div class="card-title">Hora</div><div id="timestamp" class="card-value">0</div></div>
</div>

<h3>Workers</h3>

<table>
<thead>
<tr>
<th>ID</th>
<th>URL</th>
<th>Heartbeat</th>
<th>Estado</th>
</tr>
</thead>
<tbody id="serversTable"></tbody>
</table>

<h3 style="margin-top:40px;">Backups</h3>

<input id="backupInput" placeholder="https://backup.ngrok.dev">
<button onclick="registrarBackup()">Registrar</button>

<ul id="backupList"></ul>

<script>

async function actualizar(){

const [serversRes,metricsRes,backupsRes,statusRes] =
await Promise.all([
fetch("/servers"),
fetch("/metrics"),
fetch("/backups"),
fetch("/status")
])

const servers=await serversRes.json()
const metrics=await metricsRes.json()
const backups=await backupsRes.json()
const status=await statusRes.json()

const now=Date.now()
const table=document.getElementById("serversTable")
table.innerHTML=""

let activeCount=0

for(let id in servers){

const s=servers[id]
const diff=now-s.lastPulse
const active=diff<5000
if(active) activeCount++

table.innerHTML+=\`
<tr>
<td>\${s.id}</td>
<td>\${s.url}</td>
<td>\${(diff/1000).toFixed(1)} s</td>
<td class="\${active?"active":"inactive"}">
\${active?"Activo":"Timeout"}
</td>
</tr>
\`
}

document.getElementById("totalServers").innerText=metrics.totalServers
document.getElementById("activeServers").innerText=activeCount
document.getElementById("timeouts").innerText=metrics.totalTimeouts
document.getElementById("timestamp").innerText=new Date().toLocaleTimeString()

const badge=document.getElementById("statusBadge")

if(status.isPrimary){
badge.innerText="PRIMARY"
badge.style.background="#22c55e"
}else{
badge.innerText="BACKUP"
badge.style.background="#f59e0b"
}

const list=document.getElementById("backupList")
list.innerHTML=""
backups.forEach(b=>{
    const li=document.createElement("li")
    li.style.cssText="display:flex;align-items:center;gap:10px;margin-top:8px;"
    const span=document.createElement("span")
    span.innerText=b
    const btn=document.createElement("button")
    btn.innerText="Eliminar"
    btn.style.cssText="background:#ef4444;padding:4px 10px;font-size:12px;"
    btn.onclick=()=>eliminarBackup(b)
    li.appendChild(span)
    li.appendChild(btn)
    list.appendChild(li)
})
}

async function registrarBackup(){

const input=document.getElementById("backupInput")
const url=input.value.trim()
if(!url) return

await fetch("/register-backup",{
method:"POST",
headers:{"Content-Type":"application/json"},
body:JSON.stringify({url})
})

input.value=""
}

async function eliminarBackup(url){
    await fetch("/delete-backup",{
        method:"DELETE",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({url})
    })
    await actualizar()
}

setInterval(actualizar,1000)
actualizar()

</script>

</body>
</html>
`)
})

app.listen(PORT, function () {
    console.log("Coordinator corriendo en " + PORT)
})