$ErrorActionPreference = 'Stop'

$pages = @(
    @(
        @{ Text = 'BACA K01 - FASE 3 + FASE 4'; Size = 18; Color = '0.05 0.38 0.37 rg' },
        @{ Text = 'LOCAL VERIFICATION AND MOBILE TEST REPORT'; Size = 10 },
        @{ Text = 'Recorded 20 December 2026 (Asia/Jakarta)'; Size = 9 },
        @{ Text = ' '; Size = 9 },
        @{ Text = 'SCOPE'; Size = 12; Color = '0.05 0.38 0.37 rg' },
        @{ Text = 'Backend 127.0.0.1:8080 | mock hub :8090 | integration service :8100'; Size = 9 },
        @{ Text = 'No named Cloudflare tunnel, production credential, or live partner API was used.'; Size = 9 },
        @{ Text = ' '; Size = 9 },
        @{ Text = 'SERVICE AND AUTHENTICATION'; Size = 12; Color = '0.05 0.38 0.37 rg' },
        @{ Text = 'PASS - GET /api/health returned HTTP 200; PostgreSQL SELECT 1 succeeded.'; Size = 9 },
        @{ Text = 'PASS - Partner A and B mock health endpoints returned HTTP 200.'; Size = 9 },
        @{ Text = 'PASS - Synthetic parent registration returned 201; login returned 200; child creation 201.'; Size = 9 },
        @{ Text = 'JWT was kept in process memory and not printed. No fixed demo account is seeded.'; Size = 9 },
        @{ Text = 'Register 400 diagnosis: the literal <uuid> placeholder makes the email invalid.'; Size = 9 },
        @{ Text = 'A generated example.invalid email passes validation; no server schema bug found.'; Size = 9 },
        @{ Text = ' '; Size = 9 },
        @{ Text = 'COMPOSITE FEED E2E'; Size = 12; Color = '0.05 0.38 0.37 rg' },
        @{ Text = 'ok: HTTP 200, degraded=false, two mock items from each partner.'; Size = 9 },
        @{ Text = 'empty: HTTP 200, both partner lists empty, degraded=false.'; Size = 9 },
        @{ Text = 'error: HTTP 200, degraded=true; Partner A 503, Partner B 502; Baca data retained.'; Size = 9 },
        @{ Text = 'slow: HTTP 200 after about 1.53 sec; 1500 ms upstream timeouts; Baca retained.'; Size = 9 },
        @{ Text = 'Mock unavailable: HTTP 200, both sources UPSTREAM_UNAVAILABLE; fallback returned.'; Size = 9 },
        @{ Text = 'The two partner groups are simulated mocks with fictional responses.'; Size = 9 }
    ),
    @(
        @{ Text = 'MOBILE VERIFICATION'; Size = 18; Color = '0.05 0.38 0.37 rg' },
        @{ Text = 'Jest PASS: 9 tests across 2 suites.'; Size = 10 },
        @{ Text = 'API client: Bearer forwarding, no-token call, HTTP error and network error mapping.'; Size = 9 },
        @{ Text = 'Child feed UI: loading, empty, degraded error, slow selector, retry after failure.'; Size = 9 },
        @{ Text = 'TypeScript typecheck: PASS. Expo lint: PASS.'; Size = 9 },
        @{ Text = 'Expo web export: PASS; route child-feed included (804 modules bundled).'; Size = 9 },
        @{ Text = 'CORS preflight: allowed localhost:8081 returned 204; unlisted origin returned 403.'; Size = 9 },
        @{ Text = ' '; Size = 9 },
        @{ Text = 'RELEASE AND SUBMISSION READINESS'; Size = 12; Color = '0.05 0.38 0.37 rg' },
        @{ Text = 'Icon, splash and EAS release-apk profile are configured.'; Size = 9 },
        @{ Text = 'No APK generated: EAS login/project linking and public production URLs are pending.'; Size = 9 },
        @{ Text = 'Integration service is loopback-only; an Android APK needs a reachable HTTPS URL.'; Size = 9 },
        @{ Text = 'The intended Baca URL is https://baca.stei.fun; Quick Tunnel host may rotate.'; Size = 9 },
        @{ Text = 'Browser/device visual pass, YouTube recording and Edunex upload remain manual.'; Size = 9 },
        @{ Text = 'Video checklist: both presenters, service/integration walkthrough, two partner'; Size = 9 },
        @{ Text = 'design responses, and no visible tokens, credentials, or personal data.'; Size = 9 },
        @{ Text = ' '; Size = 9 },
        @{ Text = 'ARTIFACTS'; Size = 12; Color = '0.05 0.38 0.37 rg' },
        @{ Text = 'README.pdf - architecture, API, access, sample requests and health checks.'; Size = 9 },
        @{ Text = 'docs/mobile/laporan-testing.pdf - this report and local verification results.'; Size = 9 },
        @{ Text = 'See docs/edunex-submission-checklist.md for pending actions and exact EAS steps.'; Size = 9 }
    )
)

function ConvertTo-PdfLiteral([string] $Text) {
    return $Text.Replace('\', '\\').Replace('(', '\(').Replace(')', '\)')
}

$objects = [System.Collections.Generic.List[string]]::new()
$objects.Add('<< /Type /Catalog /Pages 2 0 R >>')
$kids = if ($pages.Count -eq 2) { '4 0 R 6 0 R' } else { '4 0 R' }
$objects.Add("<< /Type /Pages /Kids [$kids] /Count $($pages.Count) >>")
$objects.Add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')

foreach ($pageIndex in 0..($pages.Count - 1)) {
    $pageObject = 4 + ($pageIndex * 2)
    $contentObject = $pageObject + 1
    $stream = [System.Text.StringBuilder]::new()
    $y = 790
    foreach ($line in $pages[$pageIndex]) {
        $color = if ($line.Color) { $line.Color } else { '0.12 0.22 0.25 rg' }
        [void]$stream.AppendLine("$color BT /F1 $($line.Size) Tf 48 $y Td ($((ConvertTo-PdfLiteral $line.Text))) Tj ET")
        $y -= if ($line.Size -ge 16) { 34 } elseif ($line.Size -ge 12) { 27 } else { 21 }
    }
    $streamText = $stream.ToString()
    $streamBytes = [System.Text.Encoding]::ASCII.GetByteCount($streamText)
    $objects.Add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents $contentObject 0 R >>")
    $objects.Add("<< /Length $streamBytes >>`nstream`n$streamText`nendstream")
}

$pdf = [System.Text.StringBuilder]::new()
[void]$pdf.AppendLine('%PDF-1.4')
[void]$pdf.AppendLine('%' + [char]0xE2 + [char]0xE3 + [char]0xCF + [char]0xD3)
$offsets = [System.Collections.Generic.List[int]]::new()
for ($i = 0; $i -lt $objects.Count; $i++) {
    $offsets.Add([System.Text.Encoding]::ASCII.GetByteCount($pdf.ToString()))
    [void]$pdf.AppendLine("$($i + 1) 0 obj")
    [void]$pdf.AppendLine($objects[$i])
    [void]$pdf.AppendLine('endobj')
}
$xrefOffset = [System.Text.Encoding]::ASCII.GetByteCount($pdf.ToString())
[void]$pdf.AppendLine("xref`n0 $($objects.Count + 1)`n0000000000 65535 f")
foreach ($offset in $offsets) { [void]$pdf.AppendLine(('{0:D10} 00000 n' -f $offset)) }
[void]$pdf.AppendLine("trailer`n<< /Size $($objects.Count + 1) /Root 1 0 R >>`nstartxref`n$xrefOffset`n%%EOF")

$outputPath = Join-Path $PSScriptRoot 'laporan-testing.pdf'
[System.IO.File]::WriteAllBytes($outputPath, [System.Text.Encoding]::GetEncoding(28591).GetBytes($pdf.ToString()))
Write-Output "Generated $outputPath"
