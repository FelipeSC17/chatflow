# Faz o Chatflow ligar sozinho sempre que você entrar no Windows.
# Rode uma vez (botão direito → "Executar com o PowerShell").
# Para desfazer: Unregister-ScheduledTask -TaskName 'Chatflow' -Confirm:$false
$raiz = $PSScriptRoot
$script = Join-Path $raiz 'iniciar-chatflow.ps1'
$acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`"" -WorkingDirectory $raiz
$gatilho = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$config = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Chatflow' -Description 'Liga o Chatflow (Docker, banco, WhatsApp, API e painel) e religa o que cair.' -Action $acao -Trigger $gatilho -Settings $config -Force | Out-Null

# Atalho na área de trabalho para abrir o painel.
$atalho = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Chatflow.url'
"[InternetShortcut]`r`nURL=http://localhost:3100`r`n" | Set-Content -Path $atalho -Encoding ascii

Start-ScheduledTask -TaskName 'Chatflow'
Write-Host ''
Write-Host 'Pronto! O Chatflow liga sozinho quando você entrar no Windows.'
Write-Host 'Ele leva 1 a 2 minutos para ficar no ar. Use o atalho "Chatflow" da área de trabalho.'
Read-Host 'Aperte Enter para fechar'
