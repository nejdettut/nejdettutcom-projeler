# Tarayıcıdaki Python (Pyodide) tarafı. Web Worker bu dosyayı bir kez çalıştırır.
import ast
import base64
import contextlib
import io
import json
import math
import traceback
import warnings

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

MAX_OUTPUT = 20000
MAX_FIGURES = 6
pd.set_option("display.width", 120)
pd.set_option("display.max_columns", 30)
plt.show = lambda *args, **kwargs: None  # grafikler çalıştırma sonunda toplanır

ns = {}


def reset_namespace():
    ns.clear()
    ns.update({"pd": pd, "plt": plt, "np": np, "__name__": "__main__"})


def _execute(code):
    """Kodu defter (notebook) gibi çalıştırır: son satır bir ifadeyse sonucunu yazdırır."""
    tree = ast.parse(code, "<kod>")
    last = None
    if tree.body and isinstance(tree.body[-1], ast.Expr) and not code.rstrip().endswith(";"):
        last = ast.Expression(tree.body.pop().value)
    exec(compile(tree, "<kod>", "exec"), ns)
    if last is not None:
        value = eval(compile(last, "<kod>", "eval"), ns)
        # Grafik komutlarının döndürdüğü matplotlib nesneleri yazdırılmaz.
        if value is not None and "matplotlib" not in repr(value):
            print(value)


def _format_error(error):
    if isinstance(error, SyntaxError):
        return "".join(traceback.format_exception_only(type(error), error)).strip()
    frames = [f for f in traceback.extract_tb(error.__traceback__) if f.filename == "<kod>"]
    where = "Satır %d: " % frames[-1].lineno if frames else ""
    message = "".join(traceback.format_exception_only(type(error), error)).strip()
    return where + message[:2000]


def _collect_figures():
    images = []
    for number in plt.get_fignums()[:MAX_FIGURES]:
        buffer = io.BytesIO()
        plt.figure(number).savefig(buffer, format="png", dpi=120, bbox_inches="tight")
        images.append(base64.b64encode(buffer.getvalue()).decode("ascii"))
    plt.close("all")
    return images


def _clean(value):
    """Bir hücre değerini JSON'a uygun hale getirir."""
    if value is None:
        return None
    if isinstance(value, np.generic):
        value = value.item()
    if isinstance(value, float):
        if math.isnan(value):
            return None
        if math.isinf(value):
            return str(value)
        return round(value, 4)
    if isinstance(value, (bool, int, str)):
        return value
    if value is pd.NA or value is pd.NaT:
        return None
    return str(value)


def _type_label(series):
    if pd.api.types.is_bool_dtype(series):
        return "Mantıksal"
    if pd.api.types.is_integer_dtype(series):
        return "Tam sayı"
    if pd.api.types.is_float_dtype(series):
        return "Ondalıklı sayı"
    if pd.api.types.is_datetime64_any_dtype(series):
        return "Tarih/saat"
    return "Metin"


def _analyze():
    df = ns.get("df")
    if isinstance(df, pd.Series):
        df = df.to_frame()
    if not isinstance(df, pd.DataFrame):
        return None
    columns = []
    for position, name in enumerate(df.columns):
        series = df.iloc[:, position]
        try:
            unique = int(series.nunique())
        except TypeError:
            unique = len(series)
        columns.append({
            "name": str(name),
            "literal": json.dumps(name, ensure_ascii=False) if isinstance(name, str) else repr(name),
            "dtype": str(series.dtype),
            "label": _type_label(series),
            "numeric": bool(pd.api.types.is_numeric_dtype(series) and not pd.api.types.is_bool_dtype(series)),
            "missing": int(series.isna().sum()),
            "unique": unique,
        })
    head = [[_clean(v) for v in row] for row in df.head(10).itertuples(index=False, name=None)]
    describe = None
    if len(df.columns):
        table = df.describe() if any(c["numeric"] for c in columns) else df.describe(include="all")
        describe = {
            "columns": [str(c) for c in table.columns],
            "index": [str(i) for i in table.index],
            "rows": [[_clean(v) for v in row] for row in table.itertuples(index=False, name=None)],
        }
    return {"rows": int(df.shape[0]), "columns": columns, "head": head, "describe": describe}


def run_code(code):
    output = io.StringIO()
    error = None
    plt.close("all")
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output), warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            _execute(code)
        except BaseException as exc:  # SystemExit / KeyboardInterrupt dahil
            error = _format_error(exc)
        images = _collect_figures()
    text = output.getvalue()
    if len(text) > MAX_OUTPUT:
        text = text[:MAX_OUTPUT] + "\n… (çıktı kısaltıldı)"
    try:
        analysis = _analyze()
    except Exception:
        analysis = None
    return json.dumps({"stdout": text, "error": error, "images": images, "analysis": analysis}, ensure_ascii=False)


def load_data(code):
    reset_namespace()
    return run_code(code)


def export_csv(_unused=""):
    df = ns.get("df")
    return df.to_csv(index=False) if isinstance(df, (pd.DataFrame, pd.Series)) else ""


reset_namespace()
