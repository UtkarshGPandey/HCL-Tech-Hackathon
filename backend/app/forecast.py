"""Demand forecast. Stage 1 uses a plain 7-day average; stage 2 replaces it with the tested model."""

import pandas as pd

METHOD = "Average of the last 7 days"
AVERAGE_DAYS = 7


def forecast_daily(history: pd.DataFrame, days: int) -> pd.DataFrame:
    """Expected orders per day for each product and warehouse, starting the day after the data ends."""
    today = history.Date.max()
    recent = history[history.Date > today - pd.Timedelta(days=AVERAGE_DAYS)]
    # mean() skips missing days, so a gap does not pull the estimate towards zero
    rate = recent.groupby(["Product_ID", "Warehouse_ID"]).Customer_Orders.mean()
    pairs = pd.MultiIndex.from_frame(history[["Product_ID", "Warehouse_ID"]].drop_duplicates())
    unknown = pairs.difference(rate.dropna().index)
    if len(unknown):
        names = ", ".join(" ".join(pair) for pair in unknown)
        raise ValueError(f"No customer orders in the last {AVERAGE_DAYS} days for {names}.")

    dates = pd.date_range(today + pd.Timedelta(days=1), periods=days, name="Date")
    return pd.concat({date: rate for date in dates}, names=["Date"]).rename("Units").reset_index()
