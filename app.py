import json, mimetypes, os, sqlite3, tempfile, uuid
from datetime import datetime, timezone
from flask import Flask, render_template, request, jsonify, g, send_from_directory
from werkzeug.utils import secure_filename
from dotenv import load_dotenv
from google import genai
from google.genai import types
from openai import OpenAI

load_dotenv()
BASE_DIR=os.path.dirname(os.path.abspath(__file__))
app=Flask(
    __name__,
    template_folder=os.path.join(BASE_DIR,"templates"),
    static_folder=os.path.join(BASE_DIR,"static"),
)
app.config["SECRET_KEY"]=os.getenv("FLASK_SECRET_KEY","change-this-secret")
app.config["MAX_CONTENT_LENGTH"]=4*1024*1024+512*1024

def resolve_db_path():
    custom=(os.getenv("DATABASE_PATH") or "").strip()
    if os.getenv("VERCEL") or not os.access(BASE_DIR,os.W_OK):
        if custom and os.path.isabs(custom):
            return custom
        return os.path.join(tempfile.gettempdir(),os.path.basename(custom) if custom else "farmer_chat.db")
    if custom:
        return custom
    return os.path.join(BASE_DIR,"farmer_chat.db")

DB=resolve_db_path()
UPLOAD_DIR=os.path.join(tempfile.gettempdir(),"chatbot_uploads")
os.makedirs(UPLOAD_DIR,exist_ok=True)

GEMINI_API_KEY=(os.getenv("GEMINI_API_KEY") or "").strip()
GEMINI_MODEL=(os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite").strip()
GEMINI_FALLBACK_MODELS=["gemini-3.5-flash-lite","gemini-3.5-flash","gemini-3.6-flash","gemini-3.1-flash-lite"]
OPENAI_API_KEY=(os.getenv("OPENAI_API_KEY") or "").strip()
MODEL=(os.getenv("OPENAI_MODEL") or "gpt-4.1-mini").strip()
gemini_client=genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None
openai_client=OpenAI(api_key=OPENAI_API_KEY) if OPENAI_API_KEY else None

ALLOWED_EXTS={".jpg",".jpeg",".png",".webp",".gif",".pdf",".txt",".csv",".md",".json"}
TEXT_EXTS={".txt",".csv",".md",".json"}
MAX_FILES=4
MAX_FILE_BYTES=4*1024*1024

SYSTEM_PROMPT="""You are AI Farmer Assistant, an educational agricultural chatbot.
Help with crops, soil preparation, irrigation, nutrients, pests, diseases, harvesting
and sustainable farming. Answer in the language the user uses; support Kannada and
English. Give clear practical steps. When the user uploads crop, leaf, soil, pest
images or farm files, inspect them carefully and explain what you observe and what
follow-up details (crop, district, soil type, crop stage, symptoms) would help.
Do not invent exact pesticide doses, fertilizer quantities, scheme eligibility or
local recommendations. For chemical use, tell users to follow the product label and
consult a local agriculture officer, Krishi Vigyan Kendra or qualified agronomist.
Image and text descriptions are educational guidance, not confirmed lab or disease
diagnoses. Weather, soil tests, crop variety and local advice affect recommendations."""

def db():
    if "db" not in g:
        if not os.path.exists(DB):
            init_db()
        g.db=sqlite3.connect(DB); g.db.row_factory=sqlite3.Row
    return g.db

@app.teardown_appcontext
def close_db(exc=None):
    conn=g.pop("db",None)
    if conn: conn.close()

def init_db():
    with sqlite3.connect(DB) as c:
        c.execute("""CREATE TABLE IF NOT EXISTS messages(
        id INTEGER PRIMARY KEY AUTOINCREMENT, session_key TEXT NOT NULL,
        role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL,
        attachments TEXT NOT NULL DEFAULT '[]')""")
        cols={r[1] for r in c.execute("PRAGMA table_info(messages)").fetchall()}
        if "attachments" not in cols:
            c.execute("ALTER TABLE messages ADD COLUMN attachments TEXT NOT NULL DEFAULT '[]'")
        c.execute("CREATE INDEX IF NOT EXISTS idx_session ON messages(session_key,id)")

def parse_attachments(files):
    """Validate and save uploaded images/files, returning saved metadata and raw bytes."""
    if len(files)>MAX_FILES:
        raise ValueError(f"Attach at most {MAX_FILES} files per message.")
    items=[]
    for f in files:
        if not f or not f.filename:
            continue
        orig_name=secure_filename(f.filename) or "upload"
        ext=os.path.splitext(orig_name)[1].lower()
        mime=(f.mimetype or "").split(";")[0].strip().lower()
        if not ext and mime.startswith("image/"):
            ext=mimetypes.guess_extension(mime) or ".jpg"
            orig_name+=ext
        if ext not in ALLOWED_EXTS:
            raise ValueError(f"Unsupported file type: {orig_name}. Allowed: images, PDF, TXT, CSV, MD, JSON.")
        raw=f.read()
        if not raw:
            continue
        if len(raw)>MAX_FILE_BYTES:
            raise ValueError(f"{orig_name} exceeds the 4 MB limit.")
        if not mime or mime=="application/octet-stream":
            mime=mimetypes.guess_type(orig_name)[0] or "application/octet-stream"
        os.makedirs(UPLOAD_DIR,exist_ok=True)
        stored=f"{uuid.uuid4().hex}{ext}"
        with open(os.path.join(UPLOAD_DIR,stored),"wb") as out:
            out.write(raw)
        items.append({
            "name":orig_name,
            "url":f"/uploads/{stored}",
            "mime":mime,
            "ext":ext,
            "bytes":raw,
        })
    return items

@app.route("/")
def index(): return render_template("index.html")

@app.get("/favicon.ico")
def favicon(): return ("",204)

@app.errorhandler(413)
def payload_too_large(_err):
    return jsonify(error="Upload is too large. Keep attachments under 4 MB total."),413

@app.get("/uploads/<path:filename>")
def uploaded_file(filename):
    safe_name=os.path.basename(filename)
    if safe_name!=filename:
        return jsonify(error="Invalid file name."),400
    return send_from_directory(UPLOAD_DIR,safe_name)

@app.get("/api/sessions")
def sessions():
    rows=db().execute("""
        SELECT m.session_key,
               MAX(m.created_at) AS updated_at,
               COUNT(*) AS message_count,
               (SELECT content FROM messages u
                WHERE u.session_key=m.session_key AND u.role='user'
                ORDER BY u.id ASC LIMIT 1) AS first_question,
               (SELECT attachments FROM messages u
                WHERE u.session_key=m.session_key AND u.role='user'
                ORDER BY u.id ASC LIMIT 1) AS first_attachments
        FROM messages m
        GROUP BY m.session_key
        ORDER BY MAX(m.id) DESC
        LIMIT 30
    """).fetchall()
    out=[]
    for r in rows:
        raw_q=" ".join((r["first_question"] or "").split())
        if raw_q:
            title=raw_q[:42]+("…" if len(raw_q)>42 else "")
        else:
            try:
                atts=json.loads(r["first_attachments"] or "[]")
            except ValueError:
                atts=[]
            title=("Attachment: "+atts[0].get("name","File"))[:42] if atts else "Conversation"
        out.append({
            "session_key":r["session_key"],
            "title":title,
            "updated_at":r["updated_at"],
            "message_count":r["message_count"],
        })
    return jsonify(out)

@app.get("/api/history")
def history():
    key=request.args.get("session","default")
    rows=db().execute("SELECT role,content,created_at,attachments FROM messages WHERE session_key=? ORDER BY id",(key,)).fetchall()
    out=[]
    for x in rows:
        item=dict(x)
        try:
            item["attachments"]=json.loads(item.get("attachments") or "[]")
        except ValueError:
            item["attachments"]=[]
        out.append(item)
    return jsonify(out)

def generate_reply(history_rows,msg,attachments=None):
    """Generate an assistant reply using Gemini if configured, otherwise OpenAI."""
    attachments=attachments or []
    prompt_text=msg or "Please inspect the attached image or file and give helpful agricultural guidance."

    if gemini_client is not None:
        contents=[
            types.Content(
                role="model" if x["role"]=="assistant" else "user",
                parts=[types.Part.from_text(text=x["content"] or "[Attached file/image]")],
            )
            for x in reversed(history_rows)
        ]
        user_parts=[types.Part.from_text(text=prompt_text)]
        for item in attachments:
            if item["ext"] in TEXT_EXTS:
                text_body=item["bytes"].decode("utf-8",errors="replace")[:15000]
                user_parts.append(types.Part.from_text(text=f"[Attached file: {item['name']}]\n{text_body}"))
            else:
                user_parts.append(types.Part.from_bytes(data=item["bytes"],mime_type=item["mime"]))
        contents.append(types.Content(role="user",parts=user_parts))
        models_to_try=list(dict.fromkeys([GEMINI_MODEL,*GEMINI_FALLBACK_MODELS]))
        last_exc=None
        for model_name in models_to_try:
            try:
                result=gemini_client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(system_instruction=SYSTEM_PROMPT),
                )
                return (result.text or "").strip() or "Sorry, please try again."
            except Exception as exc:
                last_exc=exc
                if getattr(exc,"code",None) in (400,401,403):
                    raise
                app.logger.warning("Gemini model %s failed (%s); trying next fallback",model_name,exc)
        raise last_exc

    if attachments:
        raise ValueError("Image and file analysis requires GEMINI_API_KEY in your .env file.")
    conversation=[{"role":"system","content":SYSTEM_PROMPT}]
    conversation += [{"role":x["role"],"content":x["content"]} for x in reversed(history_rows)]
    conversation.append({"role":"user","content":prompt_text})
    result=openai_client.responses.create(model=MODEL,input=conversation)
    return result.output_text.strip() or "Sorry, please try again."

@app.post("/api/chat")
def chat():
    if gemini_client is None and openai_client is None:
        return jsonify(error="AI API key missing. Add GEMINI_API_KEY or OPENAI_API_KEY in environment variables or .env."),503
    if request.content_type and "multipart/form-data" in request.content_type:
        msg=(request.form.get("message") or "").strip()
        key=(request.form.get("session") or "default")[:80]
        raw_files=request.files.getlist("files")
    else:
        data=request.get_json(silent=True) or {}
        msg=(data.get("message") or "").strip()
        key=(data.get("session") or "default")[:80]
        raw_files=[]

    try:
        attachments=parse_attachments(raw_files)
    except ValueError as exc:
        return jsonify(error=str(exc)),400

    if not msg and not attachments:
        return jsonify(error="Please enter a question or attach an image/file."),400
    if len(msg)>4000:
        return jsonify(error="Keep each message under 4,000 characters."),400

    old=db().execute("SELECT role,content FROM messages WHERE session_key=? ORDER BY id DESC LIMIT 12",(key,)).fetchall()
    try:
        answer=generate_reply(old,msg,attachments)
    except ValueError as exc:
        return jsonify(error=str(exc)),400
    except Exception as exc:
        app.logger.exception("AI request failed")
        code=getattr(exc,"code",None)
        if code in (429,503):
            return jsonify(error="AI service is temporarily busy due to high demand. Please try again in a moment."),503
        if code in (401,403):
            return jsonify(error="AI API key was rejected. Verify GEMINI_API_KEY / OPENAI_API_KEY and redeploy."),502
        return jsonify(error="AI service failed. Check API key, model access and internet connection."),502

    stamp=datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds")+"Z"
    public_attachments=[{"name":a["name"],"url":a["url"],"mime":a["mime"]} for a in attachments]
    c=db()
    c.execute(
        "INSERT INTO messages(session_key,role,content,created_at,attachments) VALUES(?,?,?,?,?)",
        (key,"user",msg,stamp,json.dumps(public_attachments)),
    )
    c.execute(
        "INSERT INTO messages(session_key,role,content,created_at,attachments) VALUES(?,?,?,?,?)",
        (key,"assistant",answer,stamp,"[]"),
    )
    c.commit()
    return jsonify(answer=answer,created_at=stamp,attachments=public_attachments)

@app.post("/api/clear")
def clear():
    key=((request.get_json(silent=True) or {}).get("session") or "default")[:80]
    db().execute("DELETE FROM messages WHERE session_key=?",(key,)); db().commit()
    return jsonify(ok=True)

@app.get("/health")
def health():
    provider="gemini" if gemini_client is not None else ("openai" if openai_client is not None else None)
    return jsonify(status="ok",api_key_configured=provider is not None,provider=provider)

init_db()

if __name__=="__main__":
    app.run(host="127.0.0.1",port=int(os.getenv("PORT","5000")),debug=True)
