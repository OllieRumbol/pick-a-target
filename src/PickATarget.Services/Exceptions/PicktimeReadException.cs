namespace PickATarget.Services.Exceptions;

/// <summary>
/// A read of one half-target on one day failed, so its free hours are not known (plan section 4.1).
/// It is never turned into an empty list, because an empty list means that every hour is booked.
/// </summary>
public sealed class PicktimeReadException : Exception
{
    public PicktimeReadException()
    {
    }

    public PicktimeReadException(string message)
        : base(message)
    {
    }

    public PicktimeReadException(string message, Exception innerException)
        : base(message, innerException)
    {
    }
}
