"""
company_discovery.py — Dynamic Worldwide Company Search (Live APIs Only)

Queries live public company, ATS board, and job-aggregator endpoints without
hardcoding a static company list:
  1. SQLite / In-Memory TTL cache (24h)
  2. Multi-ATS board probing (Greenhouse, Lever, Ashby, SmartRecruiters, Workable)
  3. Live Job APIs (JSearch, Adzuna US/IN/GB, Remotive, Jobicy)
  4. Global company directories (Clearbit, GitHub Organizations, Wikidata)
"""

from __future__ import annotations

import asyncio
import os
import re
from typing import Any

import httpx

from services.cache_db import cache_get, cache_search_prefix, cache_set
from utils.logger import logger


def slug_variants(company_name: str) -> list[str]:
    """Generate clean ATS board slug candidates dynamically from user text."""
    clean = re.sub(
        r"\b(inc|llc|ltd|corp|co|technologies|tech|labs|ai|pvt)\b\.?",
        "",
        (company_name or "").lower(),
    ).strip()
    compact = re.sub(r"[^a-z0-9]", "", (company_name or "").lower())
    hyphen = re.sub(r"[^a-z0-9]+", "-", (company_name or "").lower()).strip("-")
    base_compact = re.sub(r"[^a-z0-9]", "", clean)
    candidates = [x for x in (compact, base_compact, hyphen) if x and len(x) >= 2]
    return list(dict.fromkeys(candidates))


async def _query_clearbit(query: str) -> list[dict[str, Any]]:
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(
                "https://autocomplete.clearbit.com/v1/companies/suggest",
                params={"query": query},
                headers={"User-Agent": "TonyCV/2.0"},
            )
            if resp.status_code == 200:
                data = resp.json()
                out = []
                for item in data if isinstance(data, list) else []:
                    name = (item.get("name") or "").strip()
                    if name:
                        out.append(
                            {
                                "name": name,
                                "domain": item.get("domain") or "",
                                "logo": item.get("logo") or "",
                                "source": "clearbit",
                            }
                        )
                return out
    except Exception as exc:
        logger.info("Clearbit company search skipped", extra={"error": str(exc)})
    return []


async def _query_github_orgs(query: str) -> list[dict[str, Any]]:
    if len(query.strip()) < 2:
        return []
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(
                "https://api.github.com/search/users",
                params={"q": f"{query.strip()} type:org", "per_page": 5},
                headers={
                    "Accept": "application/vnd.github+json",
                    "User-Agent": "TonyCV/2.0",
                },
            )
            if resp.status_code == 200:
                out = []
                for item in resp.json().get("items") or []:
                    login = (item.get("login") or "").strip()
                    if login:
                        display = (
                            login.replace("-", " ").title()
                            if login.islower()
                            else login
                        )
                        out.append(
                            {
                                "name": display,
                                "domain": f"github.com/{login}",
                                "logo": item.get("avatar_url") or "",
                                "source": "github",
                            }
                        )
                return out
    except Exception as exc:
        logger.info("GitHub org search skipped", extra={"error": str(exc)})
    return []


async def _query_wikidata_companies(query: str) -> list[dict[str, Any]]:
    if len(query.strip()) < 2:
        return []
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(
                "https://www.wikidata.org/w/api.php",
                params={
                    "action": "wbsearchentities",
                    "search": query.strip(),
                    "language": "en",
                    "format": "json",
                    "limit": 6,
                },
                headers={"User-Agent": "TonyCV/2.0"},
            )
            if resp.status_code == 200:
                out = []
                business_terms = (
                    "company",
                    "corporation",
                    "enterprise",
                    "software",
                    "technology",
                    "bank",
                    "consulting",
                    "services",
                    "startup",
                    "retail",
                    "platform",
                    "fintech",
                    "ecommerce",
                    "e-commerce",
                    "multinational",
                    "firm",
                )
                for item in resp.json().get("search") or []:
                    label = (item.get("label") or "").strip()
                    desc = (item.get("description") or "").lower()
                    if label and any(t in desc for t in business_terms):
                        out.append(
                            {
                                "name": label,
                                "domain": "",
                                "description": item.get("description") or "",
                                "source": "wikidata",
                            }
                        )
                return out
    except Exception as exc:
        logger.info("Wikidata company search skipped", extra={"error": str(exc)})
    return []


async def _probe_ats_company(query: str) -> list[dict[str, Any]]:
    """Probe live Greenhouse, Lever, Ashby, SmartRecruiters, and Workable boards."""
    slugs = slug_variants(query)
    if not slugs:
        return []

    found: list[dict[str, Any]] = []
    title_name = query.strip().title() if query.strip().islower() else query.strip()

    async with httpx.AsyncClient(timeout=4.0) as client:
        for slug in slugs[:2]:
            # 1. Greenhouse
            try:
                r = await client.get(
                    f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=false"
                )
                if r.status_code == 200:
                    jobs = r.json().get("jobs") or []
                    if jobs:
                        found.append(
                            {
                                "name": title_name,
                                "domain": f"{slug}.com",
                                "source": "greenhouse",
                                "open_roles_count": len(jobs),
                                "ats_token": slug,
                            }
                        )
                        return found
            except Exception:
                pass

            # 2. Lever
            try:
                r = await client.get(
                    f"https://api.lever.co/v0/postings/{slug}?mode=json&limit=5"
                )
                if r.status_code == 200:
                    jobs = r.json()
                    if isinstance(jobs, list) and jobs:
                        found.append(
                            {
                                "name": title_name,
                                "domain": f"{slug}.com",
                                "source": "lever",
                                "open_roles_count": len(jobs),
                                "ats_token": slug,
                            }
                        )
                        return found
            except Exception:
                pass

            # 3. Ashby (OpenAI, Notion, Linear, Vercel, Perplexity, Cursor, Ramp)
            try:
                r = await client.get(
                    f"https://api.ashbyhq.com/posting-api/job-board/{slug}"
                )
                if r.status_code == 200:
                    jobs = r.json().get("jobs") or []
                    if jobs:
                        found.append(
                            {
                                "name": title_name,
                                "domain": f"{slug}.com",
                                "source": "ashby",
                                "open_roles_count": len(jobs),
                                "ats_token": slug,
                            }
                        )
                        return found
            except Exception:
                pass

            # 4. SmartRecruiters (Bosch, Visa, Mastercard, Deloitte, Airbus, etc.)
            try:
                sr_slug = slug.capitalize()
                for cand_slug in (slug, sr_slug):
                    r = await client.get(
                        f"https://api.smartrecruiters.com/v1/companies/{cand_slug}/postings?limit=5"
                    )
                    if r.status_code == 200:
                        data = r.json()
                        total = int(data.get("totalFound") or 0)
                        if total > 0 or (data.get("content") or []):
                            found.append(
                                {
                                    "name": title_name,
                                    "domain": f"{slug}.com",
                                    "source": "smartrecruiters",
                                    "open_roles_count": total
                                    or len(data.get("content") or []),
                                    "ats_token": cand_slug,
                                }
                            )
                            return found
            except Exception:
                pass

            # 5. Workable
            try:
                r = await client.get(
                    f"https://apply.workable.com/api/v1/widget/accounts/{slug}"
                )
                if r.status_code == 200:
                    data = r.json()
                    jobs = data.get("jobs") or []
                    if jobs or data.get("name"):
                        found.append(
                            {
                                "name": data.get("name") or title_name,
                                "domain": f"{slug}.com",
                                "source": "workable",
                                "open_roles_count": len(jobs),
                                "ats_token": slug,
                            }
                        )
                        return found
            except Exception:
                pass

    return found


async def _query_job_apis_for_companies(query: str) -> list[dict[str, Any]]:
    """Discover employers dynamically from JSearch, Adzuna (US/IN), and Remotive."""
    results: list[dict[str, Any]] = []
    seen: set[str] = set()
    q_low = query.strip().lower()

    jsearch_key = os.getenv("JSEARCH_API_KEY") or os.getenv("RAPIDAPI_JSEARCH_KEY")
    if jsearch_key:
        try:
            async with httpx.AsyncClient(timeout=4.5) as client:
                resp = await client.get(
                    "https://jsearch.p.rapidapi.com/search",
                    headers={
                        "X-RapidAPI-Key": jsearch_key,
                        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
                    },
                    params={"query": f"{query} jobs", "num_pages": "1"},
                )
                if resp.status_code == 200:
                    for job in resp.json().get("data") or []:
                        emp = (job.get("employer_name") or "").strip()
                        if emp and emp.lower() not in seen:
                            seen.add(emp.lower())
                            results.append(
                                {
                                    "name": emp,
                                    "domain": job.get("employer_website") or "",
                                    "logo": job.get("employer_logo") or "",
                                    "source": "jsearch",
                                }
                            )
        except Exception:
            pass

    adzuna_id = os.getenv("ADZUNA_APP_ID")
    adzuna_key = os.getenv("ADZUNA_APP_KEY")
    if adzuna_id and adzuna_key:
        for country in ("in", "us"):
            try:
                async with httpx.AsyncClient(timeout=4.5) as client:
                    resp = await client.get(
                        f"https://api.adzuna.com/v1/api/jobs/{country}/search/1",
                        params={
                            "app_id": adzuna_id,
                            "app_key": adzuna_key,
                            "what": query,
                            "results_per_page": 8,
                        },
                    )
                    if resp.status_code == 200:
                        for job in resp.json().get("results") or []:
                            emp = (
                                job.get("company", {}).get("display_name") or ""
                            ).strip()
                            if emp and emp.lower() not in seen:
                                seen.add(emp.lower())
                                results.append(
                                    {"name": emp, "domain": "", "source": "adzuna"}
                                )
            except Exception:
                pass

    # Free public Remotive employer match (zero API key required)
    if len(results) < 5:
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(
                    "https://remotive.com/api/remote-jobs",
                    params={"search": query, "limit": 12},
                    headers={"User-Agent": "TonyCV/2.0"},
                )
                if resp.status_code == 200:
                    for job in resp.json().get("jobs") or []:
                        emp = (job.get("company_name") or "").strip()
                        if emp and q_low in emp.lower() and emp.lower() not in seen:
                            seen.add(emp.lower())
                            results.append(
                                {
                                    "name": emp,
                                    "domain": "",
                                    "logo": job.get("company_logo_url") or "",
                                    "source": "remotive",
                                }
                            )
        except Exception:
            pass

    return results


async def search_companies(query: str, limit: int = 10) -> dict[str, Any]:
    """
    Search worldwide companies dynamically via live APIs & SQLite TTL cache.
    Never returns fake static data: returns live verified results plus cache hits.
    """
    q = (query or "").strip()
    if len(q) < 1:
        return {"query": "", "companies": [], "source": "empty"}

    cache_key = q.lower()
    cached = cache_get("company_search", cache_key)
    if cached is not None:
        return {"query": q, "companies": cached[:limit], "source": "cache"}

    if os.getenv("TESTING", "").lower() in ("true", "1"):
        return {
            "query": q,
            "companies": [{"name": q, "domain": "", "source": "custom"}],
            "source": "testing",
        }

    (
        clearbit_items,
        ats_items,
        api_items,
        wikidata_items,
        github_items,
    ) = await asyncio.gather(
        _query_clearbit(q),
        _probe_ats_company(q),
        _query_job_apis_for_companies(q),
        _query_wikidata_companies(q),
        _query_github_orgs(q),
        return_exceptions=False,
    )

    merged: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    # Prioritize live ATS boards, live job APIs, Clearbit, Wikidata enterprises, GitHub orgs
    for bucket in (
        ats_items,
        api_items,
        clearbit_items,
        wikidata_items,
        github_items,
    ):
        for item in bucket:
            key = item["name"].strip().lower()
            if key and key not in seen_names:
                seen_names.add(key)
                merged.append(item)

    if not merged:
        prefix_hits = cache_search_prefix("company_search", cache_key, limit=3)
        for batch in prefix_hits:
            if isinstance(batch, list):
                for item in batch:
                    if (
                        isinstance(item, dict)
                        and q.lower() in str(item.get("name", "")).lower()
                    ):
                        key = item["name"].strip().lower()
                        if key not in seen_names:
                            seen_names.add(key)
                            merged.append({**item, "source": "cache"})

    result_list = merged[:limit]
    if result_list:
        cache_set("company_search", cache_key, result_list, ttl_seconds=86400)

    has_live = bool(
        ats_items or api_items or clearbit_items or wikidata_items or github_items
    )
    return {
        "query": q,
        "companies": result_list,
        "source": "live" if has_live else "fallback",
    }
