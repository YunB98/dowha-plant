// 정적 HTML로 빌드해서 S3 + CloudFront로 배포한다 (ADR 0015, 0021, 0028).
// - trailingSlash: /plants → /plants/index.html. CloudFront Function이 끝의 /를 index.html로 바꾼다
// - images.unoptimized: 정적 배포에는 이미지 변환 서버가 없다
// - rewrites: 로컬 개발(next dev)에서만 /api는 로컬 API로, /images(공개 사진)는 운영 사이트로 넘긴다.
//   운영은 같은 도메인의 CloudFront가 둘 다 받는다
const isDev = process.env.NODE_ENV === "development";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  ...(isDev && {
    rewrites: async () => [
      { source: "/api/:path*", destination: `${process.env.DEV_API_URL ?? "http://127.0.0.1:8000"}/api/:path*` },
      { source: "/images/:path*", destination: "https://dowha-plant.shop/images/:path*" },
    ],
  }),
};

export default nextConfig;
