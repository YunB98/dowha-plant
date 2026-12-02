# deploy — prod 서버 구성

EC2(t4g.micro) 한 대에서 Docker Compose로 실행한다. 이 폴더 내용이 서버의 `/opt/dowha`에 그대로 놓인다.

| 서비스 | 메모리 제한 | 외부 노출 |
|---|---|---|
| nginx | 32MB | 443 (CloudFront만, 보안 그룹) |
| api (FastAPI) | 160MB | Nginx 뒤 `/api/*`, `/q/*` |
| postgres | 192MB | 없음 |
| umami | 256MB | `/umami/script.js`, `/umami/api/send`만. 관리 화면 `127.0.0.1:3000` |
| prometheus | 64MB | `127.0.0.1:9090` |
| alertmanager | 32MB | 없음 (텔레그램으로 보냄) |
| node-exporter | 32MB | 없음 |
| grafana (`dashboard` 프로필) | 128MB | `127.0.0.1:3001`, 필요할 때만 |

상시 합계 768MB + OS 약 150MB (ADR 0022).

## 비밀값 (SSM Parameter Store, `/dowha-plant/prod/`)
| 이름 | 만드는 곳 |
|---|---|
| `origin-verify-secret`, `postgres-password`, `umami-db-password`, `umami-app-secret`, `grafana-admin-password`, `session-secret` | Terraform (`infra/envs/prod`) |
| `telegram-bot-token`, `telegram-chat-id` | **직접** (외부 발급 값이라 Terraform 상태에 두지 않음) |
| `github-dispatch-token` (선택) | **직접**. 사이트 자동 재빌드용 GitHub 토큰 (아래 "사이트 자동 재빌드") |

텔레그램 값 넣기 (봇은 @BotFather에서 만들고, 채팅 ID는 봇에게 말을 건 뒤 `getUpdates`로 확인):
```bash
aws ssm put-parameter --name /dowha-plant/prod/telegram-bot-token --type SecureString --value '<토큰>'
aws ssm put-parameter --name /dowha-plant/prod/telegram-chat-id   --type String       --value '<채팅 ID>'
```

## 배포
```bash
sudo /opt/dowha/scripts/deploy.sh <백엔드 이미지 태그>
```
1. SSM 값으로 `.env`, Alertmanager 설정을 만든다 (권한 600, 저장소에 올리지 않음)
2. 오리진 인증서를 Let's Encrypt DNS-01로 받거나 갱신하고, 하루 두 번 갱신 타이머를 설치한다
   (처음 실행하면 Let's Encrypt 가입 약관에 동의한 것으로 처리된다)
3. ECR 로그인 → `docker compose pull` → `up -d`

## 관리자 계정 (ADR 0025)
계정은 API로 만들 수 없고, 서버 안에서 명령으로만 만든다. 비밀번호는 화면에 보이지 않게 직접 입력한다.
명령 인자로 넘기지 말 것 (셸 기록과 SSM 실행 기록에 남는다).
```bash
aws ssm start-session --target <인스턴스 ID>          # 대화형 셸 (send-command가 아니라)
cd /opt/dowha
sudo docker compose exec api python -m app.admin_cli create-user owner --role owner
sudo docker compose exec api python -m app.admin_cli list
```
| 상황 | 명령 |
|---|---|
| 비밀번호를 잊었다 | `set-password owner` (모든 기기 로그아웃도 같이 된다) |
| 휴대폰을 잃어버렸다, 로그인 실패 경보(`AdminLoginFailures`)가 왔다 | `logout-all owner` 후 `set-password owner` |
| 모든 계정을 한 번에 로그아웃 | SSM `session-secret` 값을 바꾸고 다시 배포 |

## 정기 작업 (systemd 타이머, deploy.sh가 설치)
| 타이머 | 시각 | 하는 일 | 확인 |
|---|---|---|---|
| `dowha-cert-renew` | 하루 두 번 | 오리진 인증서 갱신 | `journalctl -u dowha-cert-renew` |
| `dowha-pii-purge` | 매일 03:30 KST | 보관 기간이 지난 문의의 개인정보 삭제 | `journalctl -u dowha-pii-purge` |

```bash
systemctl list-timers 'dowha-*'                                       # 다음 실행 시각
sudo docker compose exec -T api python -m app.purge --dry-run        # 지금 지울 대상 수
```
경보 `PiiPurgeOverdue`가 오면: 타이머가 켜져 있는지(`systemctl status dowha-pii-purge.timer`), 마지막 실행 로그를 본다.

## 운영자 접속 (SSM 포트 포워딩)
```bash
aws ssm start-session --target <인스턴스 ID> \
  --document-name AWS-StartPortForwardingSession --parameters 'portNumber=3000,localPortNumber=3000'
```
3000 Umami, 9090 Prometheus, 3001 Grafana (`docker compose --profile dashboard up -d grafana` 후).

## 모니터링 (ADR 0022, 0032)
| 무엇 | 어디서 | 알림 |
|---|---|---|
| 서버·API·가게 지표 | Prometheus (1분 수집, 7일 보관) | 경보 11개 → Alertmanager → 텔레그램 |
| 대시보드 | Grafana `도화` 폴더: 서버, API, 가게 | 없음 (보는 용도, 필요할 때만 켠다) |
| 서버가 통째로 멈춤 | UptimeRobot (서버 밖, ADR 0019) | 텔레그램 |

Grafana 보기 (평소에는 꺼 둔다, 메모리 128MB):
```bash
# 서버에서 (SSM 세션)
cd /opt/dowha && sudo docker compose --profile dashboard up -d grafana
# 내 PC에서: 포트 포워딩 후 http://localhost:3001 (admin / SSM grafana-admin-password)
aws ssm start-session --target <인스턴스 ID>   --document-name AWS-StartPortForwardingSession --parameters 'portNumber=3001,localPortNumber=3001'
# 다 보면 서버에서
sudo docker compose --profile dashboard stop grafana
```
대시보드는 코드다. 고칠 때는 `deploy/monitoring/grafana/dashboards.py`를 고치고 실행해 JSON을 다시 만든다 (화면에서는 저장되지 않는다).

경보 규칙을 바꾸면 단위 테스트도 고친다: `deploy/monitoring/prometheus/tests/rules_test.yml` (CI에서 `promtool test rules`).

UptimeRobot 설정 (처음 한 번, 무료 플랜):
1. 계정을 만들고 2단계 인증을 켠다
2. Integrations → Telegram을 연결한다
3. 모니터 3개 (HTTP(s), 5분 간격, 텔레그램 알림)
   - `https://dowha-plant.shop/` : 정적 사이트 (CloudFront·S3)
   - `https://dowha-plant.shop/api/v1/health/ready` : API와 DB. Keyword 모니터로 `"ok"`가 있는지 본다
   - `https://dowha-plant.shop/q/TEST01` : 인쇄된 QR (없는 코드도 가이드 목록으로 302)

## CI 배포 (`.github/workflows/deploy.yml`, ADR 0023)
`backend/`, `deploy/`가 바뀐 커밋이 main에 들어오면 production 승인 후 자동으로 위 배포를 실행한다.
처음 한 번만 필요한 준비:
1. prod 스택 apply로 배포 역할 생성 → `terraform output github_deploy_role_arn`
2. GitHub `production` 환경 변수 `AWS_DEPLOY_ROLE_ARN`에 그 값을 넣는다
3. 텔레그램 SSM 파라미터 두 개를 넣는다 (위 "비밀값")

## 사이트 자동 재빌드 (`.github/workflows/site-rebuild.yml`, ADR 0030)
관리 화면에서 공개 내용을 바꾸거나 블로그 새 글이 들어오면, API가 GitHub에 site-rebuild 실행을 요청한다.
승인 없이 돌고, 5분쯤 뒤 사이트에 반영된다. 토큰이 없으면 요청을 기록만 하고 경보 `SiteRebuildDispatchFailing`이 울린다.

처음 한 번만 필요한 준비:
1. prod 스택 apply로 재빌드 역할 생성 → `terraform output github_site_role_arn`
2. GitHub 저장소 Settings → Environments → `site` 만들기
   - Deployment branches: **Selected branches → `main`만**. 승인자(Required reviewers)는 두지 않는다
   - Environment variables: `AWS_SITE_ROLE_ARN` = 1의 값
3. GitHub 토큰 만들기: Settings → Developer settings → Fine-grained tokens
   - Repository access: **이 저장소만**, Permissions: **Actions: Read and write** 하나만 (Contents 쓰기는 주지 않는다)
   - 만료일을 정하고 캘린더에 적어 둔다. 만료되면 경보가 울린다
4. 토큰을 SSM에 넣고 다시 배포 (deploy.sh가 읽어 API 환경 변수로 넘긴다)
   ```powershell
   $t = Read-Host "GitHub 토큰" -AsSecureString
   aws ssm put-parameter --profile dowha-admin --name /dowha-plant/prod/github-dispatch-token --type SecureString --overwrite `
     --value ([Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($t)))
   ```

확인: Actions 탭에서 site-rebuild를 손으로 실행해도 된다 (커밋을 비우면 main).
토큰을 바꾸면 SSM 값을 덮어쓰고 다시 배포한다. 토큰이 새면 GitHub에서 폐기하면 끝이다 (할 수 있는 일이 워크플로 실행뿐).
