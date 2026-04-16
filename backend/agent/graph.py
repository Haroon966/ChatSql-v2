from __future__ import annotations

from langgraph.graph import END, StateGraph

from agent.nodes import (
    execute_sql,
    find_relevant_tables,
    format_response,
    generate_sql,
    generate_visualization,
    understand_question,
    validate_sql,
)
from agent.state import AgentState


def should_retry_sql(state: AgentState) -> str:
    """After validate_sql: run SQL if valid; otherwise loop generation (no fixed attempt cap)."""
    if state.get("error"):
        return "format_response"
    if state.get("sql_valid"):
        return "execute_sql"
    return "generate_sql"


def after_execute_sql(state: AgentState) -> str:
    """After execute_sql: finish on success; on execution failure retry from generate_sql."""
    if state.get("error"):
        return "format_response"
    if state.get("sql_valid"):
        return "format_response"
    return "generate_sql"


def build_graph():
    graph = StateGraph(AgentState)

    graph.add_node("understand_question", understand_question)
    graph.add_node("find_relevant_tables", find_relevant_tables)
    graph.add_node("generate_sql", generate_sql)
    graph.add_node("validate_sql", validate_sql)
    graph.add_node("execute_sql", execute_sql)
    graph.add_node("format_response", format_response)
    graph.add_node("generate_visualization", generate_visualization)

    graph.set_entry_point("understand_question")
    graph.add_edge("understand_question", "find_relevant_tables")
    graph.add_edge("find_relevant_tables", "generate_sql")
    graph.add_edge("generate_sql", "validate_sql")
    graph.add_conditional_edges(
        "validate_sql",
        should_retry_sql,
        {
            "generate_sql": "generate_sql",
            "execute_sql": "execute_sql",
            "format_response": "format_response",
        },
    )
    graph.add_conditional_edges(
        "execute_sql",
        after_execute_sql,
        {
            "format_response": "format_response",
            "generate_sql": "generate_sql",
        },
    )
    graph.add_edge("format_response", "generate_visualization")
    graph.add_edge("generate_visualization", END)

    return graph.compile()


agent_graph = build_graph()
