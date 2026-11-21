"""Demo users for scripts/seed-demo. Runs inside the backend API container:

    docker exec -i biletflow-api-1 python - < scripts/seed-demo/users.py

Registration is rate-limited and needs email verification, so accounts are created with the
backend's own seed helper (verified, password `password123`). Idempotent. Prints the accounts as
JSON for seed.mjs.
"""

import json
import os

from app.cli import _user
from app.core.db import SessionLocal, utcnow
from app.models import OrganizerProfile, PayoutAccount, Role

PASSWORD = "password123"
DOMAIN = "demo.biletflow.kz"
N_ORGANIZERS = int(os.environ.get("SEED_ORGANIZERS") or 6)
N_STAFF = int(os.environ.get("SEED_STAFF") or 3)
N_ATTENDEES = int(os.environ.get("SEED_ATTENDEES") or 60)

FIRST = [
    "Aruzhan", "Dias", "Aigerim", "Nurlan", "Madina", "Yerlan", "Dana", "Timur", "Kamila", "Arman",
    "Zhanna", "Bauyrzhan", "Aliya", "Daniyar", "Saule", "Askar", "Inkar", "Ruslan", "Gulnaz", "Alikhan",
    "Assel", "Marat", "Togzhan", "Sanzhar", "Moldir", "Yersultan", "Akbota", "Nursultan", "Dinara", "Olzhas",
]
LAST = [
    "Abenova", "Bekov", "Seitkali", "Nurlanov", "Omarova", "Zhumabayev", "Iskakova", "Kassymov",
    "Tulegenova", "Sarsenbayev", "Akhmetova", "Dzhaksybekov", "Mukhamedova", "Utepov", "Rakhimova",
]
ORGS = [
    ("Almaty Tech Community", "Almaty Tech Community LLP"),
    ("Astana Live", "Astana Live Events LLP"),
    ("Steppe Sound", "Steppe Sound IE"),
    ("Qazaq Theatre Guild", "Qazaq Theatre Guild PF"),
    ("Shymkent Sports Club", "Shymkent Sports Club LLP"),
    ("Silk Road Expo", "Silk Road Expo LLP"),
    ("KBTU Student Union", "KBTU Student Union PF"),
    ("Karaganda Arts Hub", "Karaganda Arts Hub IE"),
]


def name(i: int) -> str:
    return f"{FIRST[i % len(FIRST)]} {LAST[(i * 7) % len(LAST)]}"


def main() -> None:
    out = {"password": PASSWORD, "organizers": [], "staff": [], "attendees": []}
    with SessionLocal() as db:
        for i in range(N_ORGANIZERS):
            display, legal = ORGS[i % len(ORGS)]
            email = f"organizer{i + 1}@{DOMAIN}"
            user = _user(db, email, PASSWORD, name(i + 3), [Role.ORGANIZER])
            if db.get(OrganizerProfile, user.id) is None:
                db.add(OrganizerProfile(user_id=user.id, display_name=display, contact_email=email))
            if db.get(PayoutAccount, user.id) is None:
                # Demonstration details only; verification is simulated.
                db.add(
                    PayoutAccount(
                        user_id=user.id,
                        legal_name=legal,
                        tax_id=f"9001013{i:05d}",
                        bank_name="Demo Bank Kazakhstan",
                        iban=f"KZ{i + 10:02d}DEMO000000000{i:04d}",
                        verified_at=utcnow(),
                    )
                )
            out["organizers"].append(email)
        for i in range(N_STAFF):
            email = f"staff{i + 1}@{DOMAIN}"
            _user(db, email, PASSWORD, name(i + 11), [])
            out["staff"].append(email)
        for i in range(N_ATTENDEES):
            email = f"attendee{i + 1:02d}@{DOMAIN}"
            _user(db, email, PASSWORD, name(i), [])
            out["attendees"].append(email)
        db.commit()
    print(json.dumps(out))


main()
