# Liga o Chatflow e o mantém no ar.
#
# Roda sozinho quando você entra no Windows (tarefa "Chatflow" do Agendador de Tarefas).
# 1. Abre o Docker Desktop e espera ele ficar pronto.
# 2. Liga o banco de dados e o servidor do WhatsApp (containers do Docker).
# 3. Liga a API e o painel na versão compilada (bem mais leve que o modo de desenvolvimento).
# 4. A cada 20 segundos confere tudo e religa o que tiver caído.
#
# Para recompilar depois de mudar o código: crie o arquivo logs\reiniciar.pedido (o laço recompila e religa em até 20 s),
# ou rode .\iniciar-chatflow.ps1 -Recompilar com o sistema desligado.
# Registro do que aconteceu: pasta logs\ (inicializador.log, api.log, painel.log).
param([switch]$Recompilar)

$ErrorActionPreference = 'Continue'
$raiz = $PSScriptRoot
$logs = Join-Path $raiz 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Log([string]$mensagem) {
    $linha = "{0}  {1}" -f (Get-Date -Format 'dd/MM HH:mm:ss'), $mensagem
    [System.IO.File]::AppendAllText((Join-Path $logs 'inicializador.log'), "$linha`r`n", $utf8)
}

# Só uma cópia deste inicializador por vez (senão dois laços brigam pelas mesmas portas).
$trava = New-Object System.Threading.Mutex($false, 'Global\ChatflowInicializador')
if (-not $trava.WaitOne(0)) { Log 'Já existe um inicializador rodando; este foi encerrado.'; exit }

$dockerExe = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'

function DockerPronto {
    docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
    return ($LASTEXITCODE -eq 0)
}

function GarantirDocker {
    if (DockerPronto) { return $true }
    if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue)) {
        Log 'Docker Desktop fechado: abrindo.'
        Start-Process $dockerExe
    }
    for ($i = 0; $i -lt 48; $i++) {
        Start-Sleep -Seconds 5
        if (DockerPronto) { Log 'Docker pronto.'; return $true }
    }
    Log 'O Docker não ficou pronto em 4 minutos; tento de novo no próximo ciclo.'
    return $false
}

function GarantirContainers {
    docker compose -f (Join-Path $raiz 'banco-local\docker-compose.yml') up -d 2>$null | Out-Null
    if (Test-Path (Join-Path $raiz 'evolution\.env')) {
        docker compose -f (Join-Path $raiz 'evolution\docker-compose.yml') up -d 2>$null | Out-Null
    }
}

function BancoPronto {
    docker exec chatflow_banco_local pg_isready -U chatflow -q 2>$null
    return ($LASTEXITCODE -eq 0)
}

function PortaOuvindo([int]$porta) {
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $porta -ErrorAction SilentlyContinue)
}

function Compilar {
    Log 'Compilando a API e o painel...'
    Push-Location (Join-Path $raiz 'backend')
    npm.cmd run build *> (Join-Path $logs 'compilacao-api.log')
    $okApi = ($LASTEXITCODE -eq 0)
    Pop-Location
    Push-Location (Join-Path $raiz 'frontend')
    npm.cmd run build *> (Join-Path $logs 'compilacao-painel.log')
    $okPainel = ($LASTEXITCODE -eq 0)
    Pop-Location
    Log ("Compilação: API {0}, painel {1}." -f ($(if ($okApi) { 'ok' } else { 'FALHOU' })), ($(if ($okPainel) { 'ok' } else { 'FALHOU' })))
}

$api = $null
$painel = $null

function IniciarApi {
    Push-Location (Join-Path $raiz 'backend')
    # Aplica mudanças pendentes no banco (nunca apaga dados).
    npx.cmd prisma migrate deploy *> (Join-Path $logs 'migracoes.log')
    Pop-Location
    Log 'Ligando a API (porta 3400).'
    return Start-Process -FilePath 'node' -ArgumentList 'dist/server.js' -WorkingDirectory (Join-Path $raiz 'backend') -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $logs 'api.log') -RedirectStandardError (Join-Path $logs 'api-erros.log')
}

function IniciarPainel {
    Log 'Ligando o painel (porta 3100).'
    return Start-Process -FilePath 'node' -ArgumentList 'node_modules/next/dist/bin/next', 'start', '-p', '3100' -WorkingDirectory (Join-Path $raiz 'frontend') -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $logs 'painel.log') -RedirectStandardError (Join-Path $logs 'painel-erros.log')
}

Log '=== Inicializador do Chatflow ligado ==='
$faltaCompilar = -not (Test-Path (Join-Path $raiz 'backend\dist\server.js')) -or -not (Test-Path (Join-Path $raiz 'frontend\.next\BUILD_ID'))
if ($Recompilar -or $faltaCompilar) { Compilar }

$pedidoReinicio = Join-Path $logs 'reiniciar.pedido'

while ($true) {
    # Atualização do sistema: alguém criou logs\reiniciar.pedido. Recompila e religa a API e o painel.
    if (Test-Path $pedidoReinicio) {
        Remove-Item $pedidoReinicio -Force -ErrorAction SilentlyContinue
        Log 'Pedido de atualização recebido.'
        Compilar
        foreach ($p in @($api, $painel)) { if ($p -and -not $p.HasExited) { $p.Kill(); $p.WaitForExit(10000) | Out-Null } }
        $api = $null
        $painel = $null
        Start-Sleep -Seconds 2
    }
    if (GarantirDocker) {
        GarantirContainers
        if ((BancoPronto) -and -not (PortaOuvindo 3400) -and ($null -eq $api -or $api.HasExited)) { $api = IniciarApi }
    }
    if (-not (PortaOuvindo 3100) -and ($null -eq $painel -or $painel.HasExited)) { $painel = IniciarPainel }
    Start-Sleep -Seconds 20
}
