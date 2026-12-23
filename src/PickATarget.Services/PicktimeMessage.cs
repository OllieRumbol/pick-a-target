namespace PickATarget.Services;

/// <summary>
/// Picktime's own message, made ready for the log.
/// </summary>
internal static class PicktimeMessage
{
    // So that a long answer cannot fill the log (plan section 5).
    public const int MaxLength = 200;

    public static string Shorten(string? message)
    {
        if (string.IsNullOrEmpty(message))
        {
            return "no message";
        }

        return message.Length > MaxLength ? message[..MaxLength] : message;
    }
}
