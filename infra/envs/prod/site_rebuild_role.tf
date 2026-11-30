# GitHub Actions 사이트 재빌드 역할 (.github/workflows/site-rebuild.yml, ADR 0030)
# - 서버가 콘텐츠를 바꾸면 승인 없이 돈다. 그래서 배포 역할과 나눠, 정적 사이트를 올리는 일만 허용한다
# - site 환경에서 실행된 작업만 쓸 수 있다. 환경의 배포 브랜치는 main으로 제한한다 (GitHub 설정)
# - 할 수 없는 일: 이미지 push, 서버 명령, 소개서(files/) 외 다른 버킷, 인프라 변경

data "aws_iam_policy_document" "github_site_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["${var.github_subject_prefix}:environment:${var.github_site_environment}"]
    }
  }
}

resource "aws_iam_role" "github_site" {
  name                 = "${var.project}-github-site-${var.environment}"
  description          = "GitHub Actions static site rebuild (site bucket upload, CloudFront invalidation)"
  assume_role_policy   = data.aws_iam_policy_document.github_site_trust.json
  max_session_duration = 3600
}

data "aws_iam_policy_document" "github_site" {
  statement {
    sid       = "UploadSite"
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["${module.storage.bucket_arns["site"]}/*"]
  }

  # files/ 아래(소개서 PDF)는 서버가 관리한다. 워크플로도 제외하지만 권한으로도 막는다
  statement {
    sid       = "KeepServerFiles"
    effect    = "Deny"
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["${module.storage.bucket_arns["site"]}/files/*"]
  }

  statement {
    sid       = "ListSite"
    actions   = ["s3:ListBucket"]
    resources = [module.storage.bucket_arns["site"]]
  }

  statement {
    sid       = "InvalidateCache"
    actions   = ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"]
    resources = [module.cdn.distribution_arn]
  }

  statement {
    sid     = "ReadSiteTarget"
    actions = ["ssm:GetParameter"]
    resources = [
      "arn:aws:ssm:${var.region}:*:parameter${local.ssm_parameter_prefix}/deploy/site-bucket",
      "arn:aws:ssm:${var.region}:*:parameter${local.ssm_parameter_prefix}/deploy/cloudfront-distribution-id",
    ]
  }
}

resource "aws_iam_role_policy" "github_site" {
  name   = "site-rebuild"
  role   = aws_iam_role.github_site.id
  policy = data.aws_iam_policy_document.github_site.json
}
