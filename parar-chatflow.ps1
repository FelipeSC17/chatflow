# Desliga o Chatflow (API, painel e o inicializador). O Docker e os dados continuam como estão.
# Para ligar de novo: Iniciar a tarefa "Chatflow" no Agendador de Tarefas, ou rodar iniciar-chatflow.ps1.
Stop-ScheduledTask -TaskName 'Chatflow' -ErrorAction SilentlyContinue

# O laço do inicializador (powershell rodando iniciar-chatflow.ps1).
Get-CimInstance Win32_Process -Filter "name='powershell.exe'" |
    Where-Object { $_.CommandLine -match 'iniciar-chatflow\.ps1' -and $_.ProcessId -ne $PID } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

# Quem estiver ouvindo nas portas do Chatflow.
foreach ($porta in 3100, 3400) {
    Get-NetTCPConnection -State Listen -LocalPort $porta -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}
Write-Host 'Chatflow desligado.'
