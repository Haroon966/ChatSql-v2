from services.chart_infer import infer_chart, infer_columns_from_row, infer_type


def test_infer_type_primitives():
    assert infer_type(1) == "number"
    assert infer_type(1.5) == "number"
    assert infer_type(True) == "boolean"
    assert infer_type("x") == "string"


def test_infer_columns_from_row():
    cols = infer_columns_from_row({"a": 1, "b": "z"})
    names = {c["name"] for c in cols}
    assert names == {"a", "b"}
    assert {c["name"]: c["type"] for c in cols}["a"] == "number"


def test_infer_chart_pie_small():
    rows = [{"cat": "A", "n": 1}, {"cat": "B", "n": 2}]
    columns = [{"name": "cat", "type": "string"}, {"name": "n", "type": "number"}]
    ctype, cdata = infer_chart(rows, columns)
    # <=6 string×number rows prefer pie; 7–12 use bar (see chart_infer.py).
    assert ctype == "pie"
    assert len(cdata) == 2
