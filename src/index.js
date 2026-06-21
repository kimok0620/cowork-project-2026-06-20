// 여정연구소 — Cloudflare Worker 진입점
// 1단계: 정적 사이트 서빙 + 공개 홈 API(Postgres 연동)
// 다음 단계: 관리자 API(로그인·RBAC·CMS) 포팅
import { getSql } from "./db.js";
import { handleAuthRoutes, json } from "./auth.js";

const parseJson = (v, fallback) => {
  try {
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};

const FALLBACK_IMAGES = [
  "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=600&q=80",
  "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=600&q=80",
];

// /uploads/ 경로는 Supabase Storage 공개 URL로 변환
const resolveImage = (env, value, index = 0) => {
  const v = String(value || "").trim();
  if (!v) return FALLBACK_IMAGES[index % FALLBACK_IMAGES.length];
  if (v.startsWith("/uploads/")) {
    const file = v.replace(/^\/uploads\//, "");
    return `${env.SUPABASE_URL}/storage/v1/object/public/${env.MEDIA_BUCKET}/${file}`;
  }
  return v;
};

async function publicHomePayload(env) {
  const sql = getSql(env);

  const packages = await sql`
    SELECT id, title, region, price, description,
           itinerary_json, gallery_json, thumbnail,
           date(updated_at) AS updated_at
    FROM travel_packages
    WHERE status = 'published'
    ORDER BY id`;

  const pages = await sql`
    SELECT cp.id, cp.title, cp.type, cp.body, cp.image_url,
           date(cp.updated_at) AS updated_at, b.name AS branch_name
    FROM cms_pages cp
    LEFT JOIN branches b ON b.id = cp.branch_id
    WHERE cp.status = 'published'
    ORDER BY cp.id`;

  const publishedPackages = packages.map((item, index) => {
    const itinerary = parseJson(item.itinerary_json, []);
    const gallery = parseJson(item.gallery_json, []);
    return {
      id: item.id,
      title: item.title,
      region: item.region,
      price: item.price,
      description: item.description,
      imageUrl: resolveImage(env, item.thumbnail || gallery[0], index),
      itinerary,
      gallery,
      updatedAt: item.updated_at,
    };
  });

  const publicPage = (page, index) => ({
    id: page.id,
    title: page.title,
    body: page.body,
    type: page.type,
    branchName: page.branch_name,
    imageUrl: resolveImage(env, page.image_url, index),
    updatedAt: page.updated_at,
  });

  const destinations = pages.filter((p) => p.type === "destination").map(publicPage);
  const guides = pages.filter((p) => p.type === "guide").map(publicPage);

  return {
    destinations,
    packages: publishedPackages,
    guides,
    planner: publishedPackages.find((item) => item.itinerary.length) || publishedPackages[0] || null,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === "GET" && pathname === "/api/public/home") {
      try {
        return json(await publicHomePayload(env));
      } catch (error) {
        return json({ message: "데이터 조회 중 오류", error: String(error?.message || error) }, 500);
      }
    }

    // 관리자 API (로그인·세션·비밀번호 변경 등)
    if (pathname.startsWith("/api/admin/")) {
      try {
        return await handleAuthRoutes(getSql(env), request, env, pathname);
      } catch (error) {
        return json({ message: "서버 오류", error: String(error?.message || error) }, 500);
      }
    }

    if (pathname.startsWith("/api/")) {
      return json({ message: "알 수 없는 API 경로입니다." }, 404);
    }

    // 그 외 모든 경로 → 정적 파일(공개 사이트/관리자 화면)
    return env.ASSETS.fetch(request);
  },
};
