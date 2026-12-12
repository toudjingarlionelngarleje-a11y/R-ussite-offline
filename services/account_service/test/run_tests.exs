# v78.0 — lance les tests sans Mix (Erlang compilé sans OpenSSL, environnement
# sans Hex). Compile d’abord les modules du service et du noyau partagé :
#   elixirc ../../tools/account_audit/lib/*.ex lib/**/*.ex -o ebin
#   elixir -pa ebin test/run_tests.exs
ExUnit.start()

Code.require_file("test/account_service_test.exs")
