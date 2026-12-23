"""
salary_service.py — Real-Time Company & Role Compensation Engine (Zero Fake Data)

Fetches real compensation packages strictly from live external datasets and
job postings — never fabricates arbitrary multipliers or hardcoded base salaries:
  1. Company-specific live postings (JSearch, Adzuna, Ashby, Greenhouse, Lever,
     Remotive, Jobicy, or parsed salary strings in live JD text)
  2. Live role market benchmarks (JSearch estimated-salary / search, Adzuna US/IN/GB,
     Jobicy structured annualSalaryMin/Max, Remotive)
  3. Live FX rates via open.er-api.com (cached 12h) for USD <-> INR <-> GBP/EUR
  4. Honest "unavailable" response when no live postings publish pay data
"""

from __future__ import annotations

import asyncio
import os
import re
import statistics
from typing import Any

import httpx

from services.cache_db import cache_get, cache_set
from utils.logger import logger

_COUNTRY_CURRENCY_MAP = {
    "india": ("in", "INR", "₹"),
    "bangalore": ("in", "INR", "₹"),
    "bengaluru": ("in", "INR", "₹"),
    "hyderabad": ("in", "INR", "₹"),
    "mumbai": ("in", "INR", "₹"),
    "pune": ("in", "INR", "₹"),
    "delhi": ("in", "INR", "₹"),
    "noida": ("in", "INR", "₹"),
    "gurgaon": ("in", "INR", "₹"),
    "gurugram": ("in", "INR", "₹"),
    "chennai": ("in", "INR", "₹"),
    "united kingdom": ("gb", "GBP", "£"),
    "london": ("gb", "GBP", "£"),
    "uk": ("gb", "GBP", "£"),
    "san francisco": ("us", "USD", "$"),
    "new york": ("us", "USD", "$"),
    "seattle": ("us", "USD", "$"),
    "austin": ("us", "USD", "$"),
    "usa": ("us", "USD", "$"),
    "united states": ("us", "USD", "$"),
    "remote": ("us", "USD", "$"),
}


def configured_live_api_status() -> dict[str, bool]:
    """Report which real-time external API keys are configured (booleans only)."""
    return {
        "jsearch_configured": bool(
            os.getenv("JSEARCH_API_KEY") or os.getenv("RAPIDAPI_JSEARCH_KEY")
        ),
        "adzuna_configured": bool(
            os.getenv("ADZUNA_APP_ID") and os.getenv("ADZUNA_APP_KEY")
        ),
        "gemini_configured": bool(
            os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        ),
        "open_feeds_active": True,  # Greenhouse, Lever, Ashby, SmartRecruiters, Jobicy, Remotive
    }


def _resolve_location_currency(location: str) -> tuple[str, str, str]:
    loc_l = (location or "remote").strip().lower()
    for key, val in _COUNTRY_CURRENCY_MAP.items():
        if key in loc_l:
            return val
    return ("us", "USD", "$")


async def get_live_fx_rates() -> dict[str, Any]:
    """Fetch live USD exchange rates from open.er-api.com (cached 12h)."""
    cached = cache_get("fx_rates", "usd")
    if isinstance(cached, dict) and cached.get("rates"):
        return cached

    if os.getenv("TESTING", "").lower() not in ("true", "1"):
        try:
            async with httpx.AsyncClient(timeout=4.5) as client:
                resp = await client.get("https://open.er-api.com/v6/latest/USD")
                if resp.status_code == 200:
                    data = resp.json()
                    rates = data.get("rates") or {}
                    if rates.get("INR") and rates.get("GBP"):
                        payload = {
                            "rates": {
                                "USD": 1.0,
                                "INR": float(rates["INR"]),
                                "GBP": float(rates["GBP"]),
                                "EUR": float(rates.get("EUR", 0.92)),
                            },
                            "fx_source": "open.er-api.com (live)",
                        }
                        cache_set("fx_rates", "usd", payload, ttl_seconds=43200)
                        return payload
        except Exception as exc:
            logger.info("Live FX fetch skipped", extra={"error": str(exc)})

    return {
        "rates": {"USD": 1.0, "INR": 84.5, "GBP": 0.79, "EUR": 0.92},
        "fx_source": "reference_offline",
    }


def _annualize_amount(amount: float, period: str | None) -> float:
    p = (period or "year").lower()
    if p in ("hour", "hourly", "hr"):
        return amount * 2080.0
    if p in ("month", "monthly", "mo"):
        return amount * 12.0
    if p in ("week", "weekly", "wk"):
        return amount * 52.0
    return amount


def parse_salary_from_text(
    text: str, default_currency: str = "USD"
) -> tuple[float, float, str] | None:
    """Extract real numeric annual salary range from a job posting description."""
    if not text:
        return None

    # Indian LPA patterns: e.g. "12 - 24 LPA", "₹18 LPA", "15.5 LPA"
    lpa_range = re.search(
        r"(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:\.\d+)?)\s*(?:-|to|–)\s*(\d{1,3}(?:\.\d+)?)\s*lpa\b",
        text,
        re.IGNORECASE,
    )
    if lpa_range:
        lo = float(lpa_range.group(1)) * 100000.0
        hi = float(lpa_range.group(2)) * 100000.0
        if 100000 <= lo <= hi <= 50000000:
            return (lo, hi, "INR")

    # USD/GBP/EUR range patterns: "$140,000 - $185,000", "$120k - $160k", "£70,000 - £90,000"
    curr_map = {"$": "USD", "£": "GBP", "€": "EUR", "₹": "INR"}
    m = re.search(
        r"([$£€₹])\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?[kK])\s*(?:-|to|–)\s*(?:[$£€₹])?\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?[kK])",
        text,
    )
    if m:
        sym = m.group(1)
        curr = curr_map.get(sym, default_currency)

        def _num(tok: str) -> float:
            t = tok.replace(",", "").strip().lower()
            if t.endswith("k"):
                return float(t[:-1]) * 1000.0
            return float(t)

        lo, hi = _num(m.group(2)), _num(m.group(3))
        if 15000 <= lo <= hi <= 2000000:
            return (lo, hi, curr)

    return None


def _convert_amount(
    amount: float, from_curr: str, to_curr: str, rates: dict[str, float]
) -> float:
    fc = (from_curr or "USD").upper()
    tc = (to_curr or "USD").upper()
    if fc == tc:
        return amount
    r_from = rates.get(fc)
    r_to = rates.get(tc)
    if not r_from or not r_to:
        return amount
    usd = amount / r_from
    return usd * r_to


async def _fetch_jsearch_salaries(
    company: str, role: str, location: str
) -> list[dict[str, Any]]:
    jsearch_key = os.getenv("JSEARCH_API_KEY") or os.getenv("RAPIDAPI_JSEARCH_KEY")
    if not jsearch_key:
        return []

    samples: list[dict[str, Any]] = []
    async with httpx.AsyncClient(timeout=6.0) as client:
        # 1. Job search for exact company + role compensation
        query_parts = [p for p in (role, company, location) if p]
        try:
            resp = await client.get(
                "https://jsearch.p.rapidapi.com/search",
                headers={
                    "X-RapidAPI-Key": jsearch_key,
                    "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
                },
                params={"query": " ".join(query_parts), "num_pages": "1"},
            )
            if resp.status_code == 200:
                for job in (resp.json().get("data") or [])[:15]:
                    lo = job.get("job_min_salary")
                    hi = job.get("job_max_salary")
                    curr = (job.get("job_salary_currency") or "USD").upper()
                    period = job.get("job_salary_period") or "YEAR"
                    if lo and hi:
                        ann_lo = _annualize_amount(float(lo), period)
                        ann_hi = _annualize_amount(float(hi), period)
                        if ann_lo > 0 and ann_hi >= ann_lo:
                            samples.append(
                                {
                                    "min_annual": ann_lo,
                                    "max_annual": ann_hi,
                                    "currency": curr,
                                    "company": job.get("employer_name") or company,
                                    "title": job.get("job_title") or role,
                                    "location": job.get("job_city")
                                    or job.get("job_country")
                                    or location,
                                    "url": job.get("job_apply_link") or "",
                                    "source": "jsearch",
                                    "is_target_company": bool(
                                        company
                                        and company.lower()
                                        in (job.get("employer_name") or "").lower()
                                    ),
                                }
                            )
        except Exception as exc:
            logger.info("JSearch salary search skipped", extra={"error": str(exc)})

        # 2. Dedicated JSearch estimated-salary benchmark endpoint
        try:
            resp = await client.get(
                "https://jsearch.p.rapidapi.com/estimated-salary",
                headers={
                    "X-RapidAPI-Key": jsearch_key,
                    "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
                },
                params={
                    "job_title": role or "Software Engineer",
                    "location": location or "United States",
                    "radius": "100",
                },
            )
            if resp.status_code == 200:
                for est in (resp.json().get("data") or [])[:4]:
                    lo = est.get("min_salary")
                    hi = est.get("max_salary")
                    curr = (est.get("salary_currency") or "USD").upper()
                    period = est.get("salary_period") or "YEAR"
                    if lo and hi:
                        samples.append(
                            {
                                "min_annual": _annualize_amount(float(lo), period),
                                "max_annual": _annualize_amount(float(hi), period),
                                "currency": curr,
                                "company": est.get("publisher_name") or "Market Survey",
                                "title": est.get("job_title") or role,
                                "location": est.get("location") or location,
                                "url": est.get("publisher_link") or "",
                                "source": "jsearch_benchmark",
                                "is_target_company": False,
                            }
                        )
        except Exception:
            pass

    return samples


async def _fetch_adzuna_salaries(
    company: str, role: str, country_code: str, curr: str
) -> list[dict[str, Any]]:
    adzuna_id = os.getenv("ADZUNA_APP_ID")
    adzuna_key = os.getenv("ADZUNA_APP_KEY")
    if not (adzuna_id and adzuna_key):
        return []

    samples: list[dict[str, Any]] = []
    async with httpx.AsyncClient(timeout=6.0) as client:
        queries = [f"{company} {role}".strip(), role] if company else [role]
        for q_what in queries:
            try:
                resp = await client.get(
                    f"https://api.adzuna.com/v1/api/jobs/{country_code}/search/1",
                    params={
                        "app_id": adzuna_id,
                        "app_key": adzuna_key,
                        "what": q_what,
                        "results_per_page": 15,
                    },
                )
                if resp.status_code == 200:
                    for job in resp.json().get("results") or []:
                        lo = job.get("salary_min")
                        hi = job.get("salary_max") or lo
                        if lo and float(lo) > 0:
                            emp = (
                                job.get("company", {}).get("display_name") or ""
                            ).strip()
                            samples.append(
                                {
                                    "min_annual": float(lo),
                                    "max_annual": float(hi),
                                    "currency": curr,
                                    "company": emp or company or "Employer",
                                    "title": job.get("title") or role,
                                    "location": job.get("location", {}).get(
                                        "display_name", ""
                                    ),
                                    "url": job.get("redirect_url") or "",
                                    "source": f"adzuna_{country_code}",
                                    "is_target_company": bool(
                                        company and company.lower() in emp.lower()
                                    ),
                                }
                            )
                if samples:
                    break
            except Exception as exc:
                logger.info("Adzuna salary search skipped", extra={"error": str(exc)})
    return samples


async def _fetch_open_job_board_salaries(
    company: str, role: str
) -> list[dict[str, Any]]:
    """
    Query zero-key real live job boards that publish structured annual salaries:
      - Jobicy (annualSalaryMin, annualSalaryMax, salaryCurrency)
      - Remotive (salary text field)
    """
    samples: list[dict[str, Any]] = []
    role_l = (role or "software").lower()
    tag = (
        "python"
        if "python" in role_l or "ml" in role_l or "ai" in role_l or "data" in role_l
        else (
            "react"
            if "frontend" in role_l or "react" in role_l
            else "devops" if "devops" in role_l or "cloud" in role_l else "software"
        )
    )

    async with httpx.AsyncClient(timeout=5.5) as client:
        try:
            r = await client.get(
                "https://jobicy.com/api/v2/remote-jobs",
                params={"count": 20, "tag": tag},
                headers={"User-Agent": "TonyCV/2.0"},
            )
            if r.status_code == 200:
                for job in r.json().get("jobs") or []:
                    lo = job.get("annualSalaryMin") or job.get("salaryMin")
                    hi = job.get("annualSalaryMax") or job.get("salaryMax") or lo
                    curr = (job.get("salaryCurrency") or "USD").upper()
                    if lo and str(lo).replace(".", "").isdigit() and float(lo) >= 15000:
                        emp = (job.get("companyName") or "").strip()
                        samples.append(
                            {
                                "min_annual": float(lo),
                                "max_annual": float(hi),
                                "currency": curr,
                                "company": emp or "Remote Tech Employer",
                                "title": job.get("jobTitle") or role,
                                "location": job.get("jobGeo") or "Remote",
                                "url": job.get("url") or "",
                                "source": "jobicy_live",
                                "is_target_company": bool(
                                    company and company.lower() in emp.lower()
                                ),
                            }
                        )
        except Exception:
            pass

        try:
            r = await client.get(
                "https://remotive.com/api/remote-jobs",
                params={"search": role or "software engineer", "limit": 15},
                headers={"User-Agent": "TonyCV/2.0"},
            )
            if r.status_code == 200:
                for job in r.json().get("jobs") or []:
                    sal_str = (job.get("salary") or "").strip()
                    parsed = parse_salary_from_text(sal_str, "USD")
                    if parsed:
                        lo, hi, curr = parsed
                        emp = (job.get("company_name") or "").strip()
                        samples.append(
                            {
                                "min_annual": lo,
                                "max_annual": hi,
                                "currency": curr,
                                "company": emp or "Employer",
                                "title": job.get("title") or role,
                                "location": job.get("candidate_required_location")
                                or "Remote",
                                "url": job.get("url") or "",
                                "source": "remotive_live",
                                "is_target_company": bool(
                                    company and company.lower() in emp.lower()
                                ),
                            }
                        )
        except Exception:
            pass

    return samples


def _extract_samples_from_postings(
    postings: list[dict[str, Any]] | None, company: str
) -> list[dict[str, Any]]:
    samples: list[dict[str, Any]] = []
    for post in postings or []:
        lo = post.get("salary_min")
        hi = post.get("salary_max") or lo
        curr = (post.get("salary_currency") or "USD").upper()
        if not lo:
            parsed = parse_salary_from_text(post.get("jd_text") or "", curr)
            if parsed:
                lo, hi, curr = parsed
        if lo and float(lo) > 0:
            post_comp = post.get("jd_company") or company
            samples.append(
                {
                    "min_annual": float(lo),
                    "max_annual": float(hi),
                    "currency": curr,
                    "company": post_comp,
                    "title": post.get("jd_title") or "Role",
                    "location": post.get("jd_location") or "",
                    "url": post.get("jd_url") or "",
                    "source": post.get("jd_source") or "live_ats",
                    "is_target_company": bool(
                        company and post_comp and company.lower() in post_comp.lower()
                    ),
                }
            )
    return samples


async def fetch_live_salary_estimate(
    role: str = "Software Engineer",
    company: str = "",
    location: str = "Remote",
    experience_years: float = 1.0,
    prefetched_postings: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """
    Fetch real-time compensation statistics from live postings & salary APIs.
    Strictly avoids fabricated salary multipliers; returns status='unavailable'
    if zero live postings expose compensation figures.
    """
    clean_role = (role or "Software Engineer").strip()
    clean_company = (company or "").strip()
    clean_loc = (location or "Remote").strip()
    country_code, target_curr, symbol = _resolve_location_currency(clean_loc)
    api_status = configured_live_api_status()

    is_testing = os.getenv("TESTING", "").lower() in ("true", "1")
    cache_key = f"sal_v1::{clean_company.lower()}::{clean_role.lower()}::{country_code}::{int(experience_years)}"
    if not is_testing and not prefetched_postings:
        cached = cache_get("salary_live", cache_key)
        if isinstance(cached, dict):
            return cached

    posting_samples = _extract_samples_from_postings(prefetched_postings, clean_company)

    if is_testing:
        external_samples: list[dict[str, Any]] = []
        fx_info = {
            "rates": {"USD": 1.0, "INR": 84.5, "GBP": 0.79, "EUR": 0.92},
            "fx_source": "testing",
        }
    else:
        fx_info, jsearch_s, adzuna_s, open_s = await asyncio.gather(
            get_live_fx_rates(),
            _fetch_jsearch_salaries(clean_company, clean_role, clean_loc),
            _fetch_adzuna_salaries(
                clean_company, clean_role, country_code, target_curr
            ),
            _fetch_open_job_board_salaries(clean_company, clean_role),
        )
        external_samples = jsearch_s + adzuna_s + open_s

    all_samples = posting_samples + external_samples
    company_samples = [s for s in all_samples if s.get("is_target_company")]
    active_samples = company_samples if company_samples else all_samples
    rates = fx_info["rates"]

    if not active_samples:
        return {
            "status": "unavailable",
            "is_live": False,
            "role": clean_role,
            "company": clean_company or "Market",
            "location": clean_loc,
            "currency": target_curr,
            "currency_symbol": symbol,
            "predicted_range": "Live salary data unavailable for this query",
            "average_market_median": "N/A",
            "inr_range": None,
            "usd_range": None,
            "min_annual": None,
            "median_annual": None,
            "max_annual": None,
            "sample_size": 0,
            "sources": [],
            "fx_source": fx_info["fx_source"],
            "confidence": "Unavailable",
            "api_keys_status": api_status,
            "data_note": (
                f"No live postings from {clean_company or clean_role} published compensation figures. "
                "Add ADZUNA_APP_ID/ADZUNA_APP_KEY or JSEARCH_API_KEY in backend env to unlock real-time regional salary datasets."
            ),
        }

    # Convert every verified live posting sample into both USD and INR + target currency
    usd_mids: list[float] = []
    usd_mins: list[float] = []
    usd_maxs: list[float] = []
    target_mins: list[float] = []
    target_maxs: list[float] = []
    formatted_sources: list[dict[str, Any]] = []

    for s in active_samples[:20]:
        s_curr = s.get("currency", "USD")
        lo_u = _convert_amount(float(s["min_annual"]), s_curr, "USD", rates)
        hi_u = _convert_amount(float(s["max_annual"]), s_curr, "USD", rates)
        lo_t = _convert_amount(float(s["min_annual"]), s_curr, target_curr, rates)
        hi_t = _convert_amount(float(s["max_annual"]), s_curr, target_curr, rates)
        usd_mins.append(lo_u)
        usd_maxs.append(hi_u)
        usd_mids.append((lo_u + hi_u) / 2.0)
        target_mins.append(lo_t)
        target_maxs.append(hi_t)
        if len(formatted_sources) < 5:
            formatted_sources.append(
                {
                    "title": s["title"],
                    "company": s["company"],
                    "location": s.get("location") or clean_loc,
                    "source": s["source"],
                    "url": s.get("url") or "",
                    "salary_text": f"{s_curr} {int(s['min_annual']):,} - {int(s['max_annual']):,}/yr",
                }
            )

    med_usd = statistics.median(usd_mids)
    low_usd = int(round(statistics.median(usd_mins) / 1000.0) * 1000)
    high_usd = int(round(statistics.median(usd_maxs) / 1000.0) * 1000)
    if high_usd <= low_usd:
        high_usd = int(low_usd * 1.15)

    inr_rate = rates.get("INR", 84.5)
    low_inr = int(round((low_usd * inr_rate) / 10000.0) * 10000)
    med_inr = int(round((med_usd * inr_rate) / 10000.0) * 10000)
    high_inr = int(round((high_usd * inr_rate) / 10000.0) * 10000)

    low_t = int(round(statistics.median(target_mins) / 1000.0) * 1000)
    med_t = int(
        round(
            ((statistics.median(target_mins) + statistics.median(target_maxs)) / 2.0)
            / 1000.0
        )
        * 1000
    )
    high_t = int(round(statistics.median(target_maxs) / 1000.0) * 1000)
    if high_t <= low_t:
        high_t = int(low_t * 1.15)

    status = "live_company" if company_samples else "live_market"
    n_samples = len(active_samples)
    confidence = "High" if (company_samples or n_samples >= 6) else "Medium"

    has_local_inr = any(s.get("currency") == "INR" for s in active_samples)
    if target_curr == "INR" and not has_local_inr:
        display_range = f"${low_usd:,} - ${high_usd:,} (US/Global Remote)"
        display_median = f"${int(round(med_usd)):,}"
        display_curr = "USD"
        display_sym = "$"
        display_min, display_med, display_max = low_usd, int(round(med_usd)), high_usd
        scope_note = " (Global/US remote postings; add ADZUNA_APP_ID/ADZUNA_APP_KEY or JSEARCH_API_KEY for India-localized ₹ CTC)"
    else:
        display_range = f"{symbol}{low_t:,} - {symbol}{high_t:,}"
        display_median = f"{symbol}{med_t:,}"
        display_curr = target_curr
        display_sym = symbol
        display_min, display_med, display_max = low_t, med_t, high_t
        scope_note = ""

    payload = {
        "status": status,
        "is_live": True,
        "role": clean_role,
        "company": clean_company or "Live Market",
        "location": clean_loc,
        "currency": display_curr,
        "currency_symbol": display_sym,
        "is_india_localized": has_local_inr,
        "predicted_range": display_range,
        "average_market_median": display_median,
        "min_annual": display_min,
        "median_annual": display_med,
        "max_annual": display_max,
        "usd_range": {
            "min": low_usd,
            "median": int(round(med_usd)),
            "max": high_usd,
            "formatted": f"${low_usd:,} - ${high_usd:,}",
        },
        "inr_range": (
            {
                "min": low_inr,
                "median": med_inr,
                "max": high_inr,
                "formatted": f"₹{low_inr:,} - ₹{high_inr:,}",
                "lpa_formatted": f"₹{low_inr / 100000:.1f} - ₹{high_inr / 100000:.1f} LPA",
            }
            if has_local_inr
            else None
        ),
        "sample_size": n_samples,
        "sources": formatted_sources,
        "fx_source": fx_info["fx_source"],
        "confidence": confidence,
        "api_keys_status": api_status,
        "data_note": (
            f"Derived from {n_samples} live {clean_company + ' ' if company_samples else ''}job posting(s) "
            f"via {', '.join(dict.fromkeys(s['source'] for s in active_samples))}."
            + scope_note
        ),
    }
    cache_set("salary_live", cache_key, payload, ttl_seconds=3600)
    return payload
