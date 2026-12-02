# prod와 staging이 함께 쓰는 호스팅 영역.
# 생성 후 출력되는 네임서버 4개를 가비아 도메인 관리에서 등록한다.

resource "aws_route53_zone" "main" {
  name    = var.domain_name
  comment = "${var.project} - prod, staging 공용"

  # 영역을 지웠다 다시 만들면 네임서버가 바뀌어 가비아 설정을 다시 해야 한다.
  lifecycle {
    prevent_destroy = true
  }
}

# 루트 도메인의 TXT 레코드. 한 이름의 TXT는 레코드 하나에 값을 모아야 한다
# (나중에 메일 SPF 등을 더할 때도 이 records 목록에 추가한다)
resource "aws_route53_record" "root_txt" {
  zone_id = aws_route53_zone.main.zone_id
  name    = var.domain_name
  type    = "TXT"
  ttl     = 300
  records = [
    # 구글 서치 콘솔 도메인 속성 소유 확인 (2026-12-02). 확인이 끝나도 지우면 소유가 풀린다
    "google-site-verification=TQlaloAr5eAqQkBCfVjyTGfGdXYVJmsF88OckOiW_FU",
  ]
}
