"""Grafana 대시보드를 코드로 만든다 (ADR 0032). 패널을 고치면 이 파일을 고치고 다시 실행한다.

    python deploy/monitoring/grafana/dashboards.py

결과는 provisioning/dashboards/json/*.json. Grafana가 켜질 때 읽는다 (화면에서 고친 내용은 저장되지 않는다).
- 데이터 소스 uid는 "prometheus" (provisioning/datasources/prometheus.yml)
- 카운터는 배포 때 API가 다시 시작하면 0부터 센다. 그래서 늘 increase()·rate()로 본다 (리셋을 알아서 처리한다)
- Prometheus 보관 기간이 7일이라 그보다 긴 숫자(이번 달 문의 등)는 관리 화면 대시보드(DB)가 맡는다
"""

import json
from pathlib import Path

OUT = Path(__file__).parent / "provisioning" / "dashboards" / "json"
DS = {"type": "prometheus", "uid": "prometheus"}


class Layout:
    """패널을 왼쪽 위부터 차례로 놓는다 (한 줄 24칸)."""

    def __init__(self) -> None:
        self.x = self.y = self.row_h = 0
        self.panels: list[dict] = []
        self.next_id = 1

    def add(self, panel: dict, w: int, h: int) -> None:
        if self.x + w > 24:
            self.x, self.y, self.row_h = 0, self.y + self.row_h, 0
        panel |= {"id": self.next_id, "gridPos": {"x": self.x, "y": self.y, "w": w, "h": h}, "datasource": DS}
        self.panels.append(panel)
        self.next_id += 1
        self.x += w
        self.row_h = max(self.row_h, h)

    def row(self, title: str) -> None:
        if self.x:
            self.x, self.y, self.row_h = 0, self.y + self.row_h, 0
        self.panels.append({"id": self.next_id, "type": "row", "title": title, "collapsed": False,
                            "gridPos": {"x": 0, "y": self.y, "w": 24, "h": 1}, "panels": []})
        self.next_id += 1
        self.y += 1


def targets(*queries: tuple[str, str]) -> list[dict]:
    return [{"refId": chr(65 + i), "expr": expr, "legendFormat": legend, "datasource": DS}
            for i, (expr, legend) in enumerate(queries)]


def series(title: str, *queries: tuple[str, str], unit: str = "short", desc: str = "", stack: bool = False,
           max_: float | None = None) -> dict:
    defaults: dict = {"unit": unit, "custom": {"fillOpacity": 15, "lineWidth": 2, "showPoints": "never",
                                                "stacking": {"mode": "normal" if stack else "none"}}}
    if max_ is not None:
        defaults["max"] = max_
    return {"type": "timeseries", "title": title, "description": desc, "targets": targets(*queries),
            "fieldConfig": {"defaults": defaults, "overrides": []},
            "options": {"legend": {"displayMode": "list", "placement": "bottom"}, "tooltip": {"mode": "multi"}}}


def stat(title: str, expr: str, unit: str = "short", desc: str = "", thresholds: list[tuple[float | None, str]] | None = None,
         decimals: int | None = None) -> dict:
    steps = [{"value": v, "color": c} for v, c in (thresholds or [(None, "green")])]
    defaults: dict = {"unit": unit, "thresholds": {"mode": "absolute", "steps": steps}}
    if decimals is not None:
        defaults["decimals"] = decimals
    return {"type": "stat", "title": title, "description": desc, "targets": targets((expr, "")),
            "fieldConfig": {"defaults": defaults, "overrides": []},
            "options": {"reduceOptions": {"calcs": ["lastNotNull"], "fields": "", "values": False},
                        "colorMode": "value", "graphMode": "area", "textMode": "value"}}


def dashboard(uid: str, title: str, desc: str, layout: Layout, time_from: str = "now-24h") -> dict:
    return {"uid": uid, "title": title, "description": desc, "tags": ["dowha"], "timezone": "Asia/Seoul",
            "schemaVersion": 39, "version": 1, "editable": False, "refresh": "1m",
            "time": {"from": time_from, "to": "now"}, "panels": layout.panels,
            "annotations": {"list": []}, "templating": {"list": []}}


# 값이 한 번도 생기지 않은 카운터(오류, 문의)는 시계열이 없어 "No data"가 된다. 숫자 칸은 or vector(0)로 0을 보인다

# ---------- 서버 (node-exporter, ADR 0022의 증설 기준) ----------

def server() -> dict:
    lay = Layout()
    mem_used = "(1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes) * 100"
    swap_used = "node_memory_SwapTotal_bytes - node_memory_SwapFree_bytes"
    disk_used = '(1 - node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"}) * 100'
    cpu = '(1 - avg(rate(node_cpu_seconds_total{mode="idle"}[5m]))) * 100'

    lay.row("지금")
    lay.add(stat("수집 대상", "sum(up)", desc="정상이면 4 (prometheus, node, alertmanager, api). 경보 TargetDown",
                 thresholds=[(None, "red"), (4, "green")]), 4, 4)
    lay.add(stat("CPU", cpu, "percent", thresholds=[(None, "green"), (70, "orange"), (90, "red")], decimals=0), 5, 4)
    lay.add(stat("메모리", mem_used, "percent", desc="t4g.micro 1GB. 경보 MemoryLow",
                 thresholds=[(None, "green"), (80, "orange"), (90, "red")], decimals=0), 5, 4)
    lay.add(stat("스왑", swap_used, "bytes", desc="500MB 넘게 1시간이면 서버를 키운다 (ADR 0022, 경보 SwapHigh)",
                 thresholds=[(None, "green"), (300e6, "orange"), (500e6, "red")]), 5, 4)
    lay.add(stat("디스크", disk_used, "percent", desc="루트 볼륨. 경보 DiskSpaceLow",
                 thresholds=[(None, "green"), (75, "orange"), (85, "red")], decimals=0), 5, 4)

    lay.row("추이")
    lay.add(series("CPU 사용률", (cpu, "CPU"), ("node_load1", "load 1분"), unit="percent"), 12, 8)
    lay.add(series("메모리·스왑", ("node_memory_MemTotal_bytes - node_memory_MemAvailable_bytes", "사용 중 메모리"),
                   (swap_used, "스왑"), unit="bytes"), 12, 8)
    lay.add(series("디스크 사용률", (disk_used, "/"), unit="percent", max_=100), 12, 8)
    lay.add(series("네트워크", ('sum(rate(node_network_receive_bytes_total{device!="lo"}[5m]))', "받음"),
                   ('sum(rate(node_network_transmit_bytes_total{device!="lo"}[5m]))', "보냄"), unit="Bps"), 12, 8)
    lay.add(series("메모리 압박 (PSI)", ("rate(node_pressure_memory_waiting_seconds_total[5m]) * 100", "메모리를 기다린 시간"),
                   unit="percent", desc="메모리가 모자라 작업이 멈춰 기다린 비율. 0이 아니면 스왑을 함께 본다"), 24, 7)
    return dashboard("dowha-server", "도화 · 서버", "EC2 t4g.micro 한 대의 자원 (node-exporter)", lay)


# ---------- API (요청 수·오류·응답 시간, app/http_metrics.py) ----------

def api() -> dict:
    lay = Layout()
    req = "dowha_http_requests_total"
    dur = "dowha_http_request_duration_seconds"

    lay.row("지금 (최근 1시간)")
    lay.add(stat("요청 수", f"sum(increase({req}[1h]))", decimals=0), 6, 4)
    lay.add(stat("오류율 (5xx)", f'(sum(increase({req}{{status=~"5.."}}[1h])) or vector(0)) / clamp_min(sum(increase({req}[1h])), 1) * 100',
                 "percent", desc="경보 ApiErrorRateHigh: 10분 5% 이상 + 3건 이상",
                 thresholds=[(None, "green"), (1, "orange"), (5, "red")], decimals=1), 6, 4)
    lay.add(stat("응답 시간 p95", f"histogram_quantile(0.95, sum by (le) (rate({dur}_bucket[1h])))", "s",
                 desc="경보 ApiLatencyHigh: 15분 1초 초과", thresholds=[(None, "green"), (0.5, "orange"), (1, "red")]), 6, 4)
    lay.add(stat("문의 접수 (24시간)", "sum(increase(dowha_inquiries_created_total[24h])) or vector(0)", decimals=0), 6, 4)

    lay.row("추이")
    lay.add(series("응답 코드별 요청 (분당)",
                   (f'sum by (status) (rate({req}[5m])) * 60', "{{status}}"), unit="short", stack=True), 12, 8)
    lay.add(series("응답 시간", (f"histogram_quantile(0.5, sum by (le) (rate({dur}_bucket[5m])))", "p50"),
                   (f"histogram_quantile(0.95, sum by (le) (rate({dur}_bucket[5m])))", "p95"),
                   (f"histogram_quantile(0.99, sum by (le) (rate({dur}_bucket[5m])))", "p99"), unit="s"), 12, 8)
    lay.add(series("경로별 요청 (상위 8, 분당)",
                   (f"topk(8, sum by (route) (rate({req}[15m])) * 60)", "{{route}}"),
                   desc="route는 경로 틀 (/api/v1/plants/{plant_id}). unmatched는 없는 주소(스캐너 등)"), 12, 9)
    lay.add(series("경로별 p95 응답 시간 (느린 8곳)",
                   (f"topk(8, histogram_quantile(0.95, sum by (le, route) (rate({dur}_bucket[15m]))))", "{{route}}"),
                   unit="s", desc="사진 연결(S3 복사)·로그인(argon2)은 원래 느리다"), 12, 9)
    lay.add(series("오류 (4xx·5xx, 분당)", (f'sum by (route, status) (rate({req}{{status=~"[45].."}}[15m])) * 60', "{{status}} {{route}}"),
                   desc="401은 로그인 만료, 404 unmatched는 없는 주소 찌르기. 5xx는 서버 문제"), 24, 8)
    return dashboard("dowha-api", "도화 · API", "요청 수, 응답 코드, 응답 시간 (RED)", lay, "now-24h")


# ---------- 가게 (비즈니스 지표, app/metrics.py) ----------

def business() -> dict:
    lay = Layout()
    lay.row("최근 7일 (Prometheus 보관 기간)")
    lay.add(stat("문의 접수", "sum(increase(dowha_inquiries_created_total[7d])) or vector(0)", decimals=0), 6, 4)
    lay.add(stat("QR 스캔", "sum(increase(dowha_qr_scans_total[7d])) or vector(0)", decimals=0), 6, 4)
    lay.add(stat("사이트 자동 반영", 'sum(increase(dowha_site_rebuild_dispatches_total{result="success"}[7d])) or vector(0)', decimals=0,
                 desc="관리 화면 저장 → GitHub site-rebuild 요청 (ADR 0030)"), 6, 4)
    lay.add(stat("개인정보 삭제 지연", "max(dowha_inquiries_pii_overdue)", decimals=0,
                 desc="보관 기간이 지났는데 남은 문의. 0이어야 한다 (경보 PiiPurgeOverdue)",
                 thresholds=[(None, "green"), (1, "red")]), 6, 4)

    lay.row("추이")
    lay.add(series("문의 (유형별, 하루)", ("sum by (type) (increase(dowha_inquiries_created_total[1d]))", "{{type}}"),
                   stack=True), 12, 8)
    lay.add(series("문의 유입 경로 (하루)", ("sum by (source) (increase(dowha_inquiries_created_total[1d]))", "{{source}}"),
                   stack=True, desc="문의 폼의 '어떻게 알게 되셨나요'"), 12, 8)
    lay.add(series("QR 스캔 (결과별, 하루)", ("sum by (result) (increase(dowha_qr_scans_total[1d]))", "{{result}}"),
                   stack=True, desc="guide: 가이드로, fallback: 목록으로(사용 중지·비공개), unknown: 없는 코드"), 12, 8)
    lay.add(series("관리자 로그인 (1시간)", ("sum by (result) (increase(dowha_admin_logins_total[1h]))", "{{result}}"),
                   desc="실패가 몰리면 경보 AdminLoginFailures"), 12, 8)

    lay.row("문제 신호 (0이 정상)")
    lay.add(series("실패 (1시간)",
                   ("sum by (channel) (increase(dowha_notifications_failed_total[1h]))", "알림 {{channel}}"),
                   ('sum by (result) (increase(dowha_site_rebuild_dispatches_total{result!="success"}[1h]))', "자동 반영 {{result}}"),
                   ("sum by (operation) (increase(dowha_storage_errors_total[1h]))", "S3 {{operation}}"),
                   ("sum by (reason) (increase(dowha_uploads_rejected_total[1h]))", "업로드 거부 {{reason}}"),
                   ("sum(increase(dowha_inquiries_spam_total[1h]))", "스팸(허니팟)")), 24, 8)
    return dashboard("dowha-business", "도화 · 가게", "문의, QR, 자동 반영, 실패 신호 (최근 7일)", lay, "now-7d")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, build in (("server", server), ("api", api), ("business", business)):
        path = OUT / f"{name}.json"
        path.write_text(json.dumps(build(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(path)


if __name__ == "__main__":
    main()
