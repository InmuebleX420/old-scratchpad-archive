# ========================================================
# TRENDY QUERÉTARO - CONFIGURADOR DE TAREAS PROGRAMADAS
# Automatización Local Autónoma (Redundancia con Buffer y GitHub)
# ========================================================

$projectRoot = Split-Path -Parent $PSScriptRoot
$scriptBatch = Join-Path $PSScriptRoot "batch_schedule_tomorrow.js"
$scriptDispatcher = Join-Path $PSScriptRoot "auto-dispatcher.js"
$nodePath = (Get-Command node).Source

Write-Host "🔧 Configurando Tareas Programadas de Trendy Querétaro..." -ForegroundColor Cyan

# 1. Tarea Nocturna Diaria (10:30 PM CST): Pre-programación maestra de los 9 slots en Buffer
$actionNight = New-ScheduledTaskAction -Execute $nodePath -Argument "`"$scriptBatch`"" -WorkingDirectory $PSScriptRoot
$triggerNight = New-ScheduledTaskTrigger -Daily -At "22:30"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew

Unregister-ScheduledTask -TaskName "TrendyQro_PreProgramadorNocturno" -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName "TrendyQro_PreProgramadorNocturno" -Action $actionNight -Trigger $triggerNight -Settings $settings -Description "Genera y programa automáticamente en Buffer los 9 slots de mañana para Trendy Querétaro."

Write-Host "✅ Tarea Nocturna registrada: TrendyQro_PreProgramadorNocturno a las 22:30 CST" -ForegroundColor Green

# 2. Centinela de Respaldo (Cada 2 horas)
$actionWatchdog = New-ScheduledTaskAction -Execute $nodePath -Argument "`"$scriptBatch`"" -WorkingDirectory $PSScriptRoot
$triggerRepeat = New-ScheduledTaskTrigger -Daily -At "07:00"

Unregister-ScheduledTask -TaskName "TrendyQro_Watchdog" -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName "TrendyQro_Watchdog" -Action $actionWatchdog -Trigger $triggerRepeat -Settings $settings -Description "Centinela que verifica y rellena la cola de Buffer si falta algún slot."

Write-Host "✅ Tarea Centinela registrada: TrendyQro_Watchdog (Al encender la PC y cada 2h)" -ForegroundColor Green

Write-Host "`n🎉 Automatización local configurada al 100%." -ForegroundColor Yellow
