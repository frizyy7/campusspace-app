import os
from flask import Flask, request, jsonify
from flask_cors import CORS

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    from supabase import create_client, Client
except ImportError:
    create_client = None
    Client = None

APP_ENV = os.getenv("APP_ENV", "development").strip()
CORS_ORIGINS_RAW = os.getenv("CORS_ORIGINS", "*").strip()
CORS_ORIGINS = "*" if CORS_ORIGINS_RAW == "*" else [o.strip() for o in CORS_ORIGINS_RAW.split(",") if o.strip()]

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": CORS_ORIGINS}})  # Mengizinkan komunikasi HTTP Front-End & Back-End via config env


@app.after_request
def add_no_cache_headers(response):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    return response

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "").strip()

supabase = None
supabase_init_error = None
if SUPABASE_URL and SUPABASE_KEY and create_client is not None:
    try:
        supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    except Exception as e:
        supabase_init_error = str(e)


@app.route("/", methods=["GET"])
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "service": "CampusSpace API",
        "environment": APP_ENV,
        "storage": "supabase" if supabase else "in-memory",
        "has_url": bool(SUPABASE_URL),
        "has_key": bool(SUPABASE_KEY),
        "has_sdk": create_client is not None,
        "init_error": supabase_init_error
    }), 200

# Penyimpanan fallback in-memory jika .env Supabase belum diisi
data_store = {
    "users": [
        {"user_id": "U01", "name": "Abyan Rahman Al Fariz", "student_id": "103112430021", "password": "123", "role": "student"},
        {"user_id": "U02", "name": "Faiz Az-Zahra Winanto P.", "student_id": "103112430001", "password": "123", "role": "student"},
        {"user_id": "U03", "name": "Khanif Yunan Pratama", "student_id": "103112430017", "password": "123", "role": "student"},
        {"user_id": "U04", "name": "Admin Lab Informatika", "student_id": "19880101", "password": "admin", "role": "admin"}
    ],
    "items": [
        {"item_id": "I01", "item_name": "Epson EB-X500 Projector", "category": "Electronics", "status": "Available"},
        {"item_id": "I02", "item_name": "Discussion Room 304 - TULT", "category": "Room", "status": "Borrowed"},
        {"item_id": "I03", "item_name": "Aula Rachmat Effendi", "category": "Room", "status": "Available"}
    ],
    "bookings": [
        {"booking_id": "B01", "user_id": "U01", "item_id": "I02", "borrow_date": "2026-11-20", "status": "Approved"}
    ]
}


def _next_user_id(users_list):
    """Generate user_id berikutnya (U01, U02, ...) tanpa bentrok jika ada user terhapus."""
    max_num = 0
    for u in users_list:
        uid = u.get("user_id", "")
        if uid.startswith("U") and uid[1:].isdigit():
            max_num = max(max_num, int(uid[1:]))
    return f"U{max_num + 1:02d}"


def _next_booking_id(bookings_list):
    """Generate booking_id berikutnya (B01, B02, ...) secara otomatis & unik."""
    max_num = 0
    for b in bookings_list:
        bid = b.get("booking_id", "")
        if bid.startswith("B") and bid[1:].isdigit():
            max_num = max(max_num, int(bid[1:]))
    return f"B{max_num + 1:02d}"


def _next_item_id(items_list):
    """Generate item_id berikutnya (I01, I02, ...) secara otomatis & unik."""
    max_num = 0
    for i in items_list:
        iid = i.get("item_id", "")
        if iid.startswith("I") and iid[1:].isdigit():
            max_num = max(max_num, int(iid[1:]))
    return f"I{max_num + 1:02d}"


# ==========================================
# ENDPOINT AUTENTIKASI (LOGIN & REGISTER)
# ==========================================
@app.route("/api/register", methods=["POST"])
def register():
    body = request.get_json(force=True)
    name = body.get("name", "").strip()
    student_id = body.get("student_id", "").strip()
    password = body.get("password", "").strip()

    if not name or not student_id or not password:
        return jsonify({"error": "Semua field wajib diisi"}), 400

    if supabase:
        existing = supabase.table("users").select("user_id").eq("student_id", student_id).execute()
        if existing.data:
            return jsonify({"error": "Student ID sudah terdaftar"}), 409

        all_users = supabase.table("users").select("user_id").execute().data
        new_user = {
            "user_id": _next_user_id(all_users),
            "name": name,
            "student_id": student_id,
            "password": password,
            "role": "student"
        }
        res = supabase.table("users").insert(new_user).execute()
        return jsonify({"message": "Registrasi berhasil", "user": res.data[0]}), 201

    if any(u["student_id"] == student_id for u in data_store["users"]):
        return jsonify({"error": "Student ID sudah terdaftar"}), 409

    new_user = {
        "user_id": _next_user_id(data_store["users"]),
        "name": name,
        "student_id": student_id,
        "password": password,
        "role": "student"
    }
    data_store["users"].append(new_user)
    return jsonify({"message": "Registrasi berhasil", "user": new_user}), 201


@app.route("/api/login", methods=["POST"])
def login():
    body = request.get_json(force=True)
    student_id = body.get("student_id", "").strip()
    password = body.get("password", "").strip()

    if supabase:
        res = (
            supabase.table("users")
            .select("user_id, name, student_id, password, role")
            .eq("student_id", student_id)
            .eq("password", password)
            .execute()
        )
        if not res.data:
            return jsonify({"error": "Student ID atau password salah"}), 401
        return jsonify({"message": "Login berhasil", "user": res.data[0]}), 200

    user = next((u for u in data_store["users"] if u["student_id"] == student_id and u["password"] == password), None)
    if not user:
        return jsonify({"error": "Student ID atau password salah"}), 401

    return jsonify({"message": "Login berhasil", "user": user}), 200


# ==========================================
# CRUD ENTITAS 1: USERS
# ==========================================
@app.route("/api/users", methods=["GET", "POST"])
def handle_users():
    if request.method == "GET":
        if supabase:
            res = supabase.table("users").select("user_id, name, student_id, password, role").order("user_id").execute()
            return jsonify(res.data), 200
        return jsonify(data_store["users"]), 200

    body = request.get_json(force=True)
    name = body.get("name", "").strip()
    student_id = body.get("student_id", "").strip()
    password = body.get("password", "123").strip() or "123"
    role = body.get("role", "student").strip() or "student"

    if not name or not student_id:
        return jsonify({"error": "Nama dan Student ID wajib diisi"}), 400

    if supabase:
        existing = supabase.table("users").select("user_id").eq("student_id", student_id).execute()
        if existing.data:
            return jsonify({"error": "Student ID sudah terdaftar"}), 409

        all_users = supabase.table("users").select("user_id").execute().data
        new_user = {
            "user_id": body.get("user_id") or _next_user_id(all_users),
            "name": name,
            "student_id": student_id,
            "password": password,
            "role": role
        }
        res = supabase.table("users").insert(new_user).execute()
        return jsonify(res.data[0]), 201

    if any(u["student_id"] == student_id for u in data_store["users"]):
        return jsonify({"error": "Student ID sudah terdaftar"}), 409

    new_user = {
        "user_id": body.get("user_id") or _next_user_id(data_store["users"]),
        "name": name,
        "student_id": student_id,
        "password": password,
        "role": role
    }
    data_store["users"].append(new_user)
    return jsonify(new_user), 201


@app.route("/api/users/<user_id>", methods=["PUT", "DELETE"])
def modify_user(user_id):
    if supabase:
        existing = supabase.table("users").select("user_id, name, student_id, password, role").eq("user_id", user_id).execute()
        if not existing.data:
            return jsonify({"error": "User tidak ditemukan"}), 404
        user = existing.data[0]

        if request.method == "PUT":
            body = request.get_json(force=True)
            updates = {
                "name": body.get("name", user["name"]).strip() or user["name"],
                "student_id": body.get("student_id", user["student_id"]).strip() or user["student_id"],
                "role": body.get("role", user["role"]).strip() or user["role"]
            }
            new_pw = body.get("password", "").strip()
            if new_pw:
                updates["password"] = new_pw
            res = supabase.table("users").update(updates).eq("user_id", user_id).execute()
            return jsonify(res.data[0]), 200

        supabase.table("users").delete().eq("user_id", user_id).execute()
        return jsonify({"message": f"User {user_id} berhasil dihapus"}), 200

    user = next((u for u in data_store["users"] if u["user_id"] == user_id), None)
    if not user:
        return jsonify({"error": "User tidak ditemukan"}), 404

    if request.method == "PUT":
        body = request.get_json(force=True)
        user["name"] = body.get("name", user["name"]).strip() or user["name"]
        user["student_id"] = body.get("student_id", user["student_id"]).strip() or user["student_id"]
        user["role"] = body.get("role", user["role"]).strip() or user["role"]
        new_pw = body.get("password", "").strip()
        if new_pw:
            user["password"] = new_pw
        return jsonify(user), 200

    data_store["users"].remove(user)
    return jsonify({"message": f"User {user_id} berhasil dihapus"}), 200


# ==========================================
# CRUD ENTITAS 2: ITEMS (INVENTARIS)
# ==========================================
@app.route("/api/items", methods=["GET", "POST"])
def handle_items():
    if request.method == "GET":
        if supabase:
            res = supabase.table("items").select("item_id, item_name, category, status").order("item_id").execute()
            return jsonify(res.data), 200
        return jsonify(data_store["items"]), 200

    body = request.get_json(force=True)
    item_id = body.get("item_id", "").strip()
    item_name = body.get("item_name", "").strip()
    category = body.get("category", "Electronics").strip()

    if not item_name:
        return jsonify({"error": "Nama Aset wajib diisi"}), 400

    if supabase:
        if not item_id:
            all_items = supabase.table("items").select("item_id").execute().data
            item_id = _next_item_id(all_items)
        else:
            existing = supabase.table("items").select("item_id").eq("item_id", item_id).execute()
            if existing.data:
                return jsonify({"error": "ID Aset sudah ada"}), 409

        new_item = {
            "item_id": item_id,
            "item_name": item_name,
            "category": category,
            "status": "Available"
        }
        res = supabase.table("items").insert(new_item).execute()
        return jsonify(res.data[0]), 201

    if not item_id:
        item_id = _next_item_id(data_store["items"])
    elif any(i["item_id"] == item_id for i in data_store["items"]):
        return jsonify({"error": "ID Aset sudah ada"}), 409

    new_item = {
        "item_id": item_id,
        "item_name": item_name,
        "category": category,
        "status": "Available"
    }
    data_store["items"].append(new_item)
    return jsonify(new_item), 201


@app.route("/api/items/<item_id>", methods=["PUT", "DELETE"])
def modify_item(item_id):
    if supabase:
        existing = supabase.table("items").select("item_id, item_name, category, status").eq("item_id", item_id).execute()
        if not existing.data:
            return jsonify({"error": "Item tidak ditemukan"}), 404
        item = existing.data[0]

        if request.method == "PUT":
            body = request.get_json(force=True)
            updates = {
                "item_name": body.get("item_name", item["item_name"]),
                "category": body.get("category", item["category"]),
                "status": body.get("status", item["status"])
            }
            res = supabase.table("items").update(updates).eq("item_id", item_id).execute()
            return jsonify(res.data[0]), 200

        supabase.table("items").delete().eq("item_id", item_id).execute()
        return jsonify({"message": f"Item {item_id} berhasil dihapus"}), 200

    item = next((i for i in data_store["items"] if i["item_id"] == item_id), None)
    if not item:
        return jsonify({"error": "Item tidak ditemukan"}), 404

    if request.method == "PUT":
        body = request.get_json(force=True)
        item["item_name"] = body.get("item_name", item["item_name"])
        item["category"] = body.get("category", item["category"])
        item["status"] = body.get("status", item["status"])
        return jsonify(item), 200

    data_store["items"].remove(item)
    return jsonify({"message": f"Item {item_id} berhasil dihapus"}), 200


# ==========================================
# CRUD ENTITAS 3: BOOKINGS (3 ENTITIES JOIN)
# ==========================================
@app.route("/api/bookings", methods=["GET", "POST"])
def handle_bookings():
    if request.method == "GET":
        if supabase:
            res = (
                supabase.table("bookings")
                .select("booking_id, user_id, item_id, borrow_date, status, users(name, student_id), items(item_name, category)")
                .order("booking_id")
                .execute()
            )
            joined_bookings = []
            for b in res.data:
                user = b.get("users") or {}
                item = b.get("items") or {}
                joined_bookings.append({
                    "booking_id": b["booking_id"],
                    "user_id": b["user_id"],
                    "student_name": user.get("name", "Unknown"),
                    "student_id": user.get("student_id", "-"),
                    "item_id": b["item_id"],
                    "item_name": item.get("item_name", "Unknown"),
                    "category": item.get("category", "-"),
                    "borrow_date": b["borrow_date"],
                    "status": b["status"]
                })
            return jsonify(joined_bookings), 200

        joined_bookings = []
        for b in data_store["bookings"]:
            user = next((u for u in data_store["users"] if u["user_id"] == b["user_id"]), {})
            item = next((i for i in data_store["items"] if i["item_id"] == b["item_id"]), {})
            joined_bookings.append({
                "booking_id": b["booking_id"],
                "user_id": b["user_id"],
                "student_name": user.get("name", "Unknown"),
                "student_id": user.get("student_id", "-"),
                "item_id": b["item_id"],
                "item_name": item.get("item_name", "Unknown"),
                "category": item.get("category", "-"),
                "borrow_date": b["borrow_date"],
                "status": b["status"]
            })
        return jsonify(joined_bookings), 200

    body = request.get_json(force=True)
    booking_id = body.get("booking_id", "").strip()
    user_id = body.get("user_id", "").strip()
    item_id = body.get("item_id", "").strip()
    borrow_date = body.get("borrow_date", "").strip()

    if not user_id or not item_id or not borrow_date:
        return jsonify({"error": "Semua data peminjaman wajib diisi"}), 400

    if supabase:
        if not booking_id:
            all_bookings = supabase.table("bookings").select("booking_id").execute().data
            booking_id = _next_booking_id(all_bookings)
        else:
            existing = supabase.table("bookings").select("booking_id").eq("booking_id", booking_id).execute()
            if existing.data:
                return jsonify({"error": "ID Booking sudah digunakan"}), 409

        user_check = supabase.table("users").select("user_id").eq("user_id", user_id).execute()
        if not user_check.data:
            return jsonify({"error": "User tidak ditemukan"}), 404

        item_check = supabase.table("items").select("item_id, status").eq("item_id", item_id).execute()
        if not item_check.data:
            return jsonify({"error": "Aset tidak ditemukan"}), 404
        if item_check.data[0]["status"] != "Available":
            return jsonify({"error": "Aset sedang dipinjam"}), 400

        new_booking = {
            "booking_id": booking_id,
            "user_id": user_id,
            "item_id": item_id,
            "borrow_date": borrow_date,
            "status": "Pending"
        }
        res = supabase.table("bookings").insert(new_booking).execute()
        return jsonify(res.data[0]), 201

    if not booking_id:
        booking_id = _next_booking_id(data_store["bookings"])
    elif any(b["booking_id"] == booking_id for b in data_store["bookings"]):
        return jsonify({"error": "ID Booking sudah digunakan"}), 409

    user = next((u for u in data_store["users"] if u["user_id"] == user_id), None)
    if not user:
        return jsonify({"error": "User tidak ditemukan"}), 404

    item = next((i for i in data_store["items"] if i["item_id"] == item_id), None)
    if not item:
        return jsonify({"error": "Aset tidak ditemukan"}), 404
    if item["status"] != "Available":
        return jsonify({"error": "Aset sedang dipinjam"}), 400

    new_booking = {
        "booking_id": booking_id,
        "user_id": user_id,
        "item_id": item_id,
        "borrow_date": borrow_date,
        "status": "Pending"
    }
    data_store["bookings"].append(new_booking)
    return jsonify(new_booking), 201


@app.route("/api/bookings/<booking_id>/approve", methods=["PUT"])
def approve_booking(booking_id):
    if supabase:
        existing = supabase.table("bookings").select("booking_id, user_id, item_id, borrow_date, status").eq("booking_id", booking_id).execute()
        if not existing.data:
            return jsonify({"error": "Booking tidak ditemukan"}), 404

        res = supabase.table("bookings").update({"status": "Approved"}).eq("booking_id", booking_id).execute()
        booking = res.data[0]
        supabase.table("items").update({"status": "Borrowed"}).eq("item_id", booking["item_id"]).execute()
        return jsonify({"message": "Booking disetujui", "booking": booking}), 200

    booking = next((b for b in data_store["bookings"] if b["booking_id"] == booking_id), None)
    if not booking:
        return jsonify({"error": "Booking tidak ditemukan"}), 404

    booking["status"] = "Approved"
    item = next((i for i in data_store["items"] if i["item_id"] == booking["item_id"]), None)
    if item:
        item["status"] = "Borrowed"

    return jsonify({"message": "Booking disetujui", "booking": booking}), 200


@app.route("/api/bookings/<booking_id>", methods=["DELETE"])
def cancel_booking(booking_id):
    if supabase:
        existing = supabase.table("bookings").select("booking_id, item_id, status").eq("booking_id", booking_id).execute()
        if not existing.data:
            return jsonify({"error": "Booking tidak ditemukan"}), 404

        booking = existing.data[0]
        if booking["status"] == "Approved":
            supabase.table("items").update({"status": "Available"}).eq("item_id", booking["item_id"]).execute()
        supabase.table("bookings").delete().eq("booking_id", booking_id).execute()
        return jsonify({"message": f"Booking {booking_id} dibatalkan"}), 200

    booking = next((b for b in data_store["bookings"] if b["booking_id"] == booking_id), None)
    if not booking:
        return jsonify({"error": "Booking tidak ditemukan"}), 404

    if booking["status"] == "Approved":
        item = next((i for i in data_store["items"] if i["item_id"] == booking["item_id"]), None)
        if item:
            item["status"] = "Available"

    data_store["bookings"].remove(booking)
    return jsonify({"message": f"Booking {booking_id} dibatalkan"}), 200


if __name__ == "__main__":
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "true").strip().lower() in ("1", "true", "yes")
    app.run(host=host, port=port, debug=debug)
