$Action = if ($env:MEDIA_ACTION) { $env:MEDIA_ACTION } else { "status" }
$SeekMs = if ($env:MEDIA_SEEK_MS) { [int64]$env:MEDIA_SEEK_MS } else { 0 }

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    $netTask.Result
}

$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$sessions = $manager.GetSessions()
$session = $sessions | Where-Object { $_.SourceAppUserModelId -like "*Spotify*" } | Select-Object -First 1
if ($null -eq $session) {
    $session = $manager.GetCurrentSession()
}

if ($null -eq $session) {
    Write-Output '{"active":false}'
    exit
}

if ($Action -eq "toggle") {
    $null = Await ($session.TryTogglePlayPauseAsync()) ([bool])
} elseif ($Action -eq "next") {
    $null = Await ($session.TrySkipNextAsync()) ([bool])
} elseif ($Action -eq "prev") {
    $null = Await ($session.TrySkipPreviousAsync()) ([bool])
} elseif ($Action -eq "seek") {
    $ticks = $SeekMs * 10000
    $null = Await ($session.TryChangePlaybackPositionAsync($ticks)) ([bool])
}

$props = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
$playback = $session.GetPlaybackInfo()
$timeline = $session.GetTimelineProperties()

$artworkBase64 = ""
if ($null -ne $props.Thumbnail) {
    try {
        $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        $size = [uint32]$stream.Size
        if ($size -gt 0) {
            $reader = New-Object Windows.Storage.Streams.DataReader($stream)
            $null = Await ($reader.LoadAsync($size)) ([uint32])
            $bytes = New-Object byte[] $size
            $reader.ReadBytes($bytes)
            $artworkBase64 = "data:image/jpeg;base64," + [Convert]::ToBase64String($bytes)
        }
    } catch {}
}

$statusName = $playback.PlaybackStatus.ToString()
$isPlaying = ($statusName -eq "Playing")
$durationMs = [int64]$timeline.EndTime.TotalMilliseconds
$positionMs = [int64]$timeline.Position.TotalMilliseconds

if ($isPlaying -and $timeline.LastUpdatedTime.Year -gt 2000) {
    $elapsed = ([DateTimeOffset]::UtcNow - $timeline.LastUpdatedTime).TotalMilliseconds
    if ($elapsed -gt 0 -and $elapsed -lt 30000) {
        $positionMs = [Math]::Min($durationMs, [int64]($positionMs + $elapsed))
    }
}

$result = @{
    active = $true
    isPlaying = $isPlaying
    title = $props.Title
    artist = $props.Artist
    album = $props.AlbumTitle
    durationMs = $durationMs
    progressMs = $positionMs
    artwork = $artworkBase64
    app = $session.SourceAppUserModelId
}

$result | ConvertTo-Json -Compress