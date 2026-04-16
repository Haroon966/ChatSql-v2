import pytest

from services.report_execution import UnsafeSqlError, assert_readonly_sql


def test_accepts_select():
    assert assert_readonly_sql("  SELECT 1  ").upper().startswith("SELECT")


def test_accepts_with_cte():
    sql = assert_readonly_sql("WITH x AS (SELECT 1 AS a) SELECT a FROM x")
    assert "WITH" in sql.upper()


def test_rejects_insert():
    with pytest.raises(UnsafeSqlError):
        assert_readonly_sql("INSERT INTO t VALUES (1)")


def test_rejects_second_statement():
    with pytest.raises(UnsafeSqlError):
        assert_readonly_sql("SELECT 1; DROP TABLE t;")
