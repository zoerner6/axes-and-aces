"""Answer Apple's 2.1 hold for Axes & Aces without touching the rest of the listing.

    python store/ios/fix-review.py            # age-rating fix + App Review notes from review-notes.txt
    python store/ios/fix-review.py --show     # print what App Store Connect has now, change nothing

Uses the same API key as fill-listing.py.
"""
import sys, time
from pathlib import Path

import jwt, requests

KEY_PATH = r"C:\dev\steps-and-scripture\secrets\AuthKey_JL975X97K8.p8"
KEY_ID = "JL975X97K8"
ISSUER = "609d047b-7c29-4529-8b10-1a5aed2efacd"
APP_ID = "6839978375"
API = "https://api.appstoreconnect.apple.com"
NOTES = (Path(__file__).parent / "review-notes.txt").read_text(encoding="utf-8").strip()


def token():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"},
                      Path(KEY_PATH).read_text(), algorithm="ES256", headers={"kid": KEY_ID})


def call(method, path, body=None, ok=(200, 201, 204)):
    r = requests.request(method, API + path, json=body,
                         headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"})
    if r.status_code not in ok:
        sys.exit(f"{method} {path} -> {r.status_code}\n{r.text[:2000]}")
    return r.json() if r.content else {}


def main():
    show = "--show" in sys.argv
    if len(NOTES) > 4000:
        sys.exit(f"Review notes are {len(NOTES)} characters; Apple's limit is 4,000.")
    infos = call("GET", f"/v1/apps/{APP_ID}/appInfos")["data"]
    for info in infos:
        ar = call("GET", f"/v1/appInfos/{info['id']}/ageRatingDeclaration")["data"]
        a = ar["attributes"]
        print(f"appInfo {info['id']} state={info['attributes'].get('state') or info['attributes'].get('appStoreState')} "
              f"rating={info['attributes'].get('appStoreAgeRating')}")
        print("  alcohol/drugs:", a.get("alcoholTobaccoOrDrugUseOrReferences"), "| horror:", a.get("horrorOrFearThemes"),
              "| fantasy violence:", a.get("violenceCartoonOrFantasy"), "| UGC:", a.get("userGeneratedContent"))
        if not show and info["attributes"].get("state") not in ("READY_FOR_DISTRIBUTION", "READY_FOR_SALE"):
            call("PATCH", f"/v1/ageRatingDeclarations/{ar['id']}", {"data": {"type": "ageRatingDeclarations", "id": ar["id"],
                 "attributes": {"alcoholTobaccoOrDrugUseOrReferences": "INFREQUENT_OR_MILD",
                                "horrorOrFearThemes": "INFREQUENT_OR_MILD"}}}, ok=(200,))
            after = call("GET", f"/v1/appInfos/{info['id']}")["data"]["attributes"]
            ar2 = call("GET", f"/v1/appInfos/{info['id']}/ageRatingDeclaration")["data"]["attributes"]
            print("  now  alcohol/drugs:", ar2.get("alcoholTobaccoOrDrugUseOrReferences"), "| horror:",
                  ar2.get("horrorOrFearThemes"), "| rating:", after.get("appStoreAgeRating"))

    for v in call("GET", f"/v1/apps/{APP_ID}/appStoreVersions?filter[platform]=IOS&limit=5")["data"]:
        va = v["attributes"]
        print(f"version {va['versionString']} {va.get('appVersionState') or va.get('appStoreState')}")
        rd = call("GET", f"/v1/appStoreVersions/{v['id']}/appStoreReviewDetail", ok=(200, 404))
        cur = (rd.get("data") or {}).get("attributes", {}).get("notes") or ""
        print(f"  review notes now: {len(cur)} characters")
        if show or va.get("appVersionState") in ("READY_FOR_DISTRIBUTION", "PROCESSING_FOR_DISTRIBUTION"):
            continue
        if not rd.get("data"):
            sys.exit("  no review details on this version; run fill-listing.py first")
        call("PATCH", f"/v1/appStoreReviewDetails/{rd['data']['id']}", {"data": {"type": "appStoreReviewDetails",
             "id": rd["data"]["id"], "attributes": {"notes": NOTES}}})
        back = call("GET", f"/v1/appStoreReviewDetails/{rd['data']['id']}")["data"]["attributes"]["notes"]
        print(f"  review notes set: {len(back)} characters, match file: {back.strip() == NOTES}")
        break


if __name__ == "__main__":
    main()
