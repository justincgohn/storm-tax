import duckdb
import pytest

COLUMNS = (
    "yearOfLoss SMALLINT, countyCode VARCHAR, occupancyType SMALLINT, "
    "amountPaidOnBuildingClaim DECIMAL(12,2), amountPaidOnContentsClaim DECIMAL(12,2), "
    "amountPaidOnIncreasedCostOfComplianceClaim DECIMAL(12,2)"
)


@pytest.fixture
def claims_file(tmp_path):
    """Write a small claims parquet. A row is (year, county, occupancy, building, contents, icc)."""

    def write(rows, name="claims.parquet"):
        path = tmp_path / name
        con = duckdb.connect()
        con.execute(f"CREATE TABLE t ({COLUMNS})")
        con.executemany("INSERT INTO t VALUES (?, ?, ?, ?, ?, ?)", rows)
        con.execute(f"COPY t TO '{path}' (FORMAT parquet)")
        con.close()
        return path

    return write
