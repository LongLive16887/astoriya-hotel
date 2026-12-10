#!/usr/bin/env bash
# Prepares SSH access to the production server in a GitHub Actions job and installs two commands:
#
#   server-ssh 'script'          runs the script on the server as root (through sudo for another user)
#   server-put <local path>...   copies files into a new temporary folder on the server, prints its path
#
# Credentials come from repository secrets, the same way as in the owner's other projects:
# VPS_HOST, VPS_USER and VPS_SSH_KEY (a private key), VPS_PORT if SSH is not on port 22.
# Or SERVER_SSH_PASSWORD, the root password. With both, the key is tried first.
#
# The whole job uses one SSH connection: the first login stays open and every later command goes
# through it. Servers that guard SSH against password guessing (fail2ban, a connection limit in
# the firewall) drop an address that connects many times in a row.
set -euo pipefail

. deploy/config.env
# Secrets pasted with a stray space or line break still work.
trim() { printf '%s' "$1" | tr -d '[:space:]'; }
host="$(trim "${VPS_HOST:-}")"
host="${host:-$SERVER_HOST}"
port="$(trim "${VPS_PORT:-}")"
port="${port:-22}"
key_user="$(trim "${VPS_USER:-}")"
key_user="${key_user:-root}"
bin="$HOME/.local/bin"
mkdir -p "$bin" ~/.ssh
chmod 700 ~/.ssh

if [ -z "${VPS_SSH_KEY:-}" ] && [ -z "${SERVER_SSH_PASSWORD:-}" ]; then
  echo "::error::Add repository secrets for the server (Settings → Secrets and variables → Actions): VPS_HOST, VPS_USER and VPS_SSH_KEY as in your other projects, or SERVER_SSH_PASSWORD with the root password."
  exit 1
fi

if [ -f deploy/ci/known_hosts ]; then
  # The server's key is pinned: no connection is spent on asking for it.
  cp deploy/ci/known_hosts ~/.ssh/known_hosts
else
  # One key type is one connection; all types only if the server has no Ed25519 key.
  ssh-keyscan -T 20 -t ed25519 -p "$port" "$host" > ~/.ssh/known_hosts 2>/dev/null || true
  [ -s ~/.ssh/known_hosts ] || ssh-keyscan -T 20 -p "$port" "$host" > ~/.ssh/known_hosts 2>/dev/null || true
  if [ ! -s ~/.ssh/known_hosts ]; then
    echo "::error::The server $host does not answer on SSH port $port (is it running, and does its firewall allow connections from GitHub?)."
    exit 1
  fi
  echo "Server host key (first connection, not pinned yet):"
  ssh-keygen -lf ~/.ssh/known_hosts
  # To pin it, save this line after the server's address as deploy/ci/known_hosts.
  cut -d' ' -f2- ~/.ssh/known_hosts
fi

# ssh asks this program for the password instead of a terminal; the password itself stays in the
# job's environment (the secret) and is never written to a file.
cat > ~/.ssh/askpass <<'ASKPASS'
#!/bin/sh
printf '%s\n' "$SERVER_SSH_PASSWORD"
ASKPASS
chmod 700 ~/.ssh/askpass

common="-o UserKnownHostsFile=$HOME/.ssh/known_hosts -o StrictHostKeyChecking=yes -o ConnectTimeout=20 -o ServerAliveInterval=30 -o Port=$port"
# The first login becomes the shared connection and stays open between the job's steps.
# Its socket needs a short path (108 bytes at most), so it gets a folder of its own.
control_dir="$(mktemp -d /tmp/ssh-XXXXXX)"
common="$common -o ControlMaster=auto -o ControlPath=$control_dir/%C -o ControlPersist=20m"
key_opts="-i $HOME/.ssh/server_key -o IdentitiesOnly=yes"
with_password="env SSH_ASKPASS=$HOME/.ssh/askpass SSH_ASKPASS_REQUIRE=force"
password_opts="-o NumberOfPasswordPrompts=1 -o KbdInteractiveAuthentication=no"
probe='echo "Connected: $(hostname), $(. /etc/os-release && echo "$PRETTY_NAME")"'
# The log is public and masks secret values, so the login is described rather than named.
if [ "$key_user" = root ]; then account="the superuser account (VPS_USER is empty or the superuser)"
else account="the account in VPS_USER (not the superuser)"; fi

# login <ssh command…>: 0 when logged in, 1 when the server refused the login, 2 when there is no
# connection. A lost connection is tried again: a connection limit lets the address in a little later.
login() {
  local attempt
  for attempt in 1 2 3; do
    if "$@" "$probe" < /dev/null 2> ~/.ssh/login_error; then return 0; fi
    if grep -q 'Permission denied' ~/.ssh/login_error; then return 1; fi
    if grep -q 'Host key verification failed' ~/.ssh/login_error; then
      echo "::error::The server's host key is not the one in deploy/ci/known_hosts (or VPS_HOST is not the address written there). If the server was reinstalled, delete that file and run again."
      exit 1
    fi
    problem="$(grep -vE '^(debug|Warning: Permanently added)' ~/.ssh/login_error | tail -1)"
    if ! printf '%s' "$problem" | grep -Eiq 'timed out|refused|reset|closed|unreachable|no route|kex_exchange|banner'; then
      echo "::error::ssh could not start: $problem"
      exit 1
    fi
    echo "No connection: $problem"
    [ "$attempt" = 3 ] || { echo "Trying again in 45 seconds…"; sleep 45; }
  done
  return 2
}

no_connection() {
  echo "::error::The server answered at first and then stopped accepting SSH connections from this address. It may limit how often one address connects (fail2ban, a firewall rule); run the workflow again in a few minutes."
  exit 1
}

public_key=""
if [ -n "${VPS_SSH_KEY:-}" ]; then
  # Only the key block is used: text copied around it, indentation and Windows line ends are dropped.
  printf '%s\n' "$VPS_SSH_KEY" | tr -d '\r' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//' > ~/.ssh/pasted_key
  sed -n '/^-----BEGIN .*PRIVATE KEY-----$/,/^-----END .*PRIVATE KEY-----$/p' ~/.ssh/pasted_key > ~/.ssh/server_key
  chmod 600 ~/.ssh/pasted_key ~/.ssh/server_key
  if public_key="$(ssh-keygen -y -P '' -f ~/.ssh/server_key 2> ~/.ssh/key_error)"; then
    # The public half is not a secret; it is what the server must list in authorized_keys.
    public_key="$(printf '%s\n' "$public_key" | awk '{print $1, $2}')"
    echo "Key from VPS_SSH_KEY: $(printf '%s\n' "$public_key" | ssh-keygen -lf - | awk '{print $2, $NF}')"
  else
    public_key=""
    if grep -Eq '^(ssh-|ecdsa-|sk-)' ~/.ssh/pasted_key; then
      echo "::warning::VPS_SSH_KEY holds a public key (a .pub file). It needs the private key: the file without .pub, from the line -----BEGIN … PRIVATE KEY----- to -----END … PRIVATE KEY-----."
    elif grep -q '^PuTTY-User-Key-File' ~/.ssh/pasted_key; then
      echo "::warning::VPS_SSH_KEY holds a PuTTY key (.ppk). Open it in PuTTYgen, choose Conversions → Export OpenSSH key and paste the exported file."
    elif [ ! -s ~/.ssh/server_key ]; then
      echo "::warning::VPS_SSH_KEY is not a private SSH key: it must hold the line -----BEGIN … PRIVATE KEY-----, the lines after it and -----END … PRIVATE KEY-----."
    elif grep -q passphrase ~/.ssh/key_error; then
      echo "::warning::The key in VPS_SSH_KEY is protected by a passphrase. Make a key without one (ssh-keygen -N \"\")."
    else
      echo "::warning::The key in VPS_SSH_KEY is damaged: $(cat ~/.ssh/key_error). Copy it again, all lines."
    fi
  fi
  rm -f ~/.ssh/pasted_key ~/.ssh/key_error
fi

key_refused() {
  echo "::warning::The server did not accept the key from VPS_SSH_KEY for $account."
  echo "The server lets in the keys listed in ~/.ssh/authorized_keys of the account. To add this one, log in to the"
  echo "server as that account and run:"
  echo "  echo '$public_key github-deploy' >> ~/.ssh/authorized_keys"
}

# How the commands of this job log in: what goes before "ssh" / "scp" and the options after it.
auth_env=""
auth_opts=""
user=""
if [ -n "$public_key" ] && [ "$key_user" = root ] && [ -n "${SERVER_SSH_PASSWORD:-}" ]; then
  # Both ways in for the same account: one connection offers the key and then the password.
  auth_env="$with_password"
  auth_opts="$key_opts -o PreferredAuthentications=publickey,password $password_opts"
  status=0
  login $auth_env ssh $auth_opts $common "root@$host" || status=$?
  [ "$status" != 2 ] || no_connection
  if [ "$status" = 0 ]; then
    user=root
    # Whether the key alone would do, asked over the connection that is already open.
    if ! $auth_env ssh $auth_opts $common "root@$host" "grep -qF '${public_key#* }' /root/.ssh/authorized_keys 2>/dev/null" < /dev/null; then
      key_refused
      echo "Logged in with SERVER_SSH_PASSWORD instead."
    fi
  else
    key_refused
    echo "::warning::The server did not accept SERVER_SSH_PASSWORD for the superuser account either (password logins for it may be turned off)."
  fi
else
  if [ -n "$public_key" ]; then
    auth_opts="$key_opts -o BatchMode=yes"
    status=0
    login ssh $auth_opts $common "$key_user@$host" || status=$?
    [ "$status" != 2 ] || no_connection
    if [ "$status" = 0 ]; then user="$key_user"; else key_refused; fi
  fi
  if [ -z "$user" ] && [ -n "${SERVER_SSH_PASSWORD:-}" ]; then
    auth_env="$with_password"
    auth_opts="-o PubkeyAuthentication=no -o PreferredAuthentications=password $password_opts"
    status=0
    login $auth_env ssh $auth_opts $common "root@$host" || status=$?
    [ "$status" != 2 ] || no_connection
    if [ "$status" = 0 ]; then
      user=root
    else
      echo "::warning::The server did not accept SERVER_SSH_PASSWORD for the superuser account (password logins for it may be turned off)."
    fi
  fi
fi
rm -f ~/.ssh/login_error

if [ -z "$user" ]; then
  echo "::error::Could not log in to the server; see the messages above."
  exit 1
fi
ssh_cmd="$auth_env ssh $auth_opts"
scp_cmd="$auth_env scp $auth_opts"

sudo_prefix=""
[ "$user" = root ] || sudo_prefix="sudo -n "

cat > "$bin/server-ssh" <<SCRIPT
#!/usr/bin/env bash
# The script goes through stdin, so nothing needs quoting.
printf '%s\n' "\$1" | $ssh_cmd $common "$user@$host" "${sudo_prefix}bash -s"
SCRIPT

cat > "$bin/server-put" <<SCRIPT
#!/usr/bin/env bash
set -euo pipefail
dir="\$($ssh_cmd $common "$user@$host" 'mktemp -d /tmp/astoria-upload.XXXXXX' < /dev/null)"
$scp_cmd $common -q -r "\$@" "$user@$host:\$dir/"
echo "\$dir"
SCRIPT

chmod +x "$bin/server-ssh" "$bin/server-put"
echo "$bin" >> "$GITHUB_PATH"
if [ "$user" != root ] && ! "$bin/server-ssh" true; then
  echo "::error::The account in VPS_USER cannot run sudo without a password. Use the superuser account, or allow this account sudo without a password."
  exit 1
fi
