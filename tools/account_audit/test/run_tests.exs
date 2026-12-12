# v77.1 — lance les tests sans Mix (utile quand Erlang est compilé sans OpenSSL).
#   elixir -pa ebin test/run_tests.exs
ExUnit.start()

Code.require_file("test/account_audit_test.exs")
